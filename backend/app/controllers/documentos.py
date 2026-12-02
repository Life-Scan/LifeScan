from dataclasses import asdict

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.deps import (
    carregar_acompanhamento_com_acesso,
    exigir_tipo,
    garantir_acompanhamento_editavel,
    obter_acompanhamento_com_acesso_de_parceiro,
    obter_usuario_atual,
)
from app.db.base import agora_utc
from app.db.sessao import obter_sessao
from app.models.documento import CategoriaDocumento, Documento, StatusDocumento
from app.models.acompanhamento import Acompanhamento
from app.models.solicitacao import TIPOS_ATENDIDOS_POR_ENVIO, Solicitacao, StatusSolicitacao
from app.models.usuario import TipoUsuario, Usuario
from app.views.documento import (
    DocumentoBuscaSaida,
    DocumentoEdicao,
    DocumentoSaida,
    RevisaoEntrada,
    TextoDocumentoSaida,
)
from app.views.paginacao import Pagina, Paginacao, paginar, paginar_lista
from app.views.qualidade_imagem import QualidadeImagemSaida
from app.services.armazenamento import (
    caminho_do_arquivo,
    confirmar_ou_remover,
    remover_do_disco,
    salvar_upload,
)
from app.services.busca_documentos import buscar_em_documento, obter_extracao, termos_de_busca
from app.services.extracao_texto import (
    ErroArquivoInvalido,
    ErroComponenteIndisponivel,
    ErroFormatoNaoSuportado,
)
from app.services.qualidade_imagem import ErroImagemInvalida, verificar_qualidade

router = APIRouter(tags=["Documentos"])

SOLICITACAO_NAO_ENCONTRADA = "Solicitação não encontrada neste acompanhamento."
DOCUMENTO_NAO_ENCONTRADO = "Documento não encontrado."


def _validar_solicitacao_para_envio(
    sessao: Session, acompanhamento: Acompanhamento, usuario: Usuario, solicitacao_id: int
) -> Solicitacao:
    """A solicitação precisa ser deste acompanhamento, estar pendente, aceitar envio de documento
    e ser destinada a quem está enviando (o médico pode atender qualquer uma)."""
    solicitacao = sessao.get(Solicitacao, solicitacao_id)
    if solicitacao is None or solicitacao.acompanhamento_id != acompanhamento.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, SOLICITACAO_NAO_ENCONTRADA)

    if usuario.tipo_usuario != TipoUsuario.medico and solicitacao.destinatario_id != usuario.id:
        if usuario.tipo_usuario == TipoUsuario.parceiro:
            # O parceiro nem enxerga as solicitações de outras pessoas
            raise HTTPException(status.HTTP_404_NOT_FOUND, SOLICITACAO_NAO_ENCONTRADA)
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Esta solicitação é destinada a outra pessoa.")

    if solicitacao.tipo not in TIPOS_ATENDIDOS_POR_ENVIO:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "Só é possível vincular o envio a solicitações de exame ou de orientação profissional.",
        )
    if solicitacao.status != StatusSolicitacao.pendente:
        raise HTTPException(status.HTTP_409_CONFLICT, "Esta solicitação não está mais pendente.")
    return solicitacao


@router.post(
    "/follow-ups/{acompanhamento_id}/documents",
    response_model=DocumentoSaida,
    status_code=status.HTTP_201_CREATED,
)
def enviar_documento(
    titulo: str = Form(..., min_length=3, max_length=150),
    categoria: CategoriaDocumento = Form(CategoriaDocumento.exame),
    solicitacao_id: int | None = Form(None),
    arquivo: UploadFile = File(...),
    acompanhamento: Acompanhamento = Depends(obter_acompanhamento_com_acesso_de_parceiro),
    usuario: Usuario = Depends(obter_usuario_atual),
    sessao: Session = Depends(obter_sessao),
) -> Documento:
    """Médico, paciente ou parceiro atribuído envia um documento.

    Se vinculado a uma solicitação de exame ou orientação profissional, ela é marcada como atendida.
    """
    garantir_acompanhamento_editavel(acompanhamento)
    solicitacao = (
        _validar_solicitacao_para_envio(sessao, acompanhamento, usuario, solicitacao_id)
        if solicitacao_id is not None
        else None
    )

    registro_arquivo = salvar_upload(arquivo, acompanhamento.id, usuario.id)
    sessao.add(registro_arquivo)
    sessao.flush()

    documento = Documento(
        acompanhamento_id=acompanhamento.id,
        solicitacao_id=solicitacao.id if solicitacao else None,
        enviado_por_id=usuario.id,
        categoria=categoria,
        titulo=titulo.strip(),
        arquivo_id=registro_arquivo.id,
    )
    sessao.add(documento)
    if solicitacao is not None:
        solicitacao.marcar_atendida()

    confirmar_ou_remover(sessao, registro_arquivo)
    return documento


@router.get(
    "/follow-ups/{acompanhamento_id}/documents",
    response_model=Pagina[DocumentoBuscaSaida] | list[DocumentoBuscaSaida],
)
def listar_documentos(
    categoria: CategoriaDocumento | None = Query(None),
    busca: str | None = Query(
        None,
        min_length=2,
        max_length=80,
        description="Procura no título e no texto extraído, sem diferenciar maiúsculas nem acentos.",
    ),
    paginacao: Paginacao = Depends(),
    acompanhamento: Acompanhamento = Depends(obter_acompanhamento_com_acesso_de_parceiro),
    usuario: Usuario = Depends(obter_usuario_atual),
    sessao: Session = Depends(obter_sessao),
):
    """Médico e paciente veem todos os documentos; o parceiro vê apenas os próprios envios.

    Com ``busca``, todos os termos precisam aparecer no título ou no texto do documento.
    A primeira busca extrai e guarda o texto dos documentos ainda não lidos (OCR local);
    o resultado traz o ``trecho`` que casou.
    """
    consulta = select(Documento).options(selectinload(Documento.enviado_por), selectinload(Documento.arquivo)).where(Documento.acompanhamento_id == acompanhamento.id)
    if usuario.tipo_usuario == TipoUsuario.parceiro:
        consulta = consulta.where(Documento.enviado_por_id == usuario.id)
    if categoria is not None:
        consulta = consulta.where(Documento.categoria == categoria)
    consulta = consulta.order_by(Documento.criado_em.desc(), Documento.id.desc())

    if busca is None:
        return paginar(sessao, consulta, paginacao)

    termos = termos_de_busca(busca)
    if not termos:
        return paginar_lista([], paginacao)

    itens: list[DocumentoBuscaSaida] = []
    for documento in sessao.scalars(consulta).unique():
        trecho = buscar_em_documento(documento, termos)
        if trecho is None:
            continue
        item = DocumentoBuscaSaida.model_validate(documento)
        item.trecho = trecho
        itens.append(item)

    # O cache de extração é gravado pela busca; sem documentos novos, não há o que salvar.
    if sessao.dirty:
        sessao.commit()
    return paginar_lista(itens, paginacao)


def _qualidade_da_foto(documento: Documento) -> QualidadeImagemSaida | None:
    """Mede a legibilidade da foto na mesma leitura que extrai o texto.

    Só imagens passam pelo componente de qualidade: um PDF, mesmo escaneado,
    não tem uma foto única para medir. Falha da IA não impede a leitura.
    """
    if not documento.arquivo.tipo_mime.startswith("image/"):
        return None
    try:
        conteudo = caminho_do_arquivo(documento.arquivo).read_bytes()
        return QualidadeImagemSaida.model_validate(asdict(verificar_qualidade(conteudo)))
    except (OSError, ErroImagemInvalida, ErroComponenteIndisponivel):
        # A qualidade é um aviso: falhar aqui nunca pode impedir a leitura do texto.
        return None


@router.get("/documents/{documento_id}/text", response_model=TextoDocumentoSaida)
def ler_texto_documento(
    documento_id: int,
    usuario: Usuario = Depends(obter_usuario_atual),
    sessao: Session = Depends(obter_sessao),
) -> TextoDocumentoSaida:
    """Extrai o texto do documento sob demanda e guarda o resultado cifrado para a busca.

    Usa o texto nativo de TXT, DOCX e PDF digital; imagens e PDF escaneado passam
    por OCR local. Para imagens, a mesma leitura mede a legibilidade da foto e
    devolve o aviso junto do texto. O parceiro só lê os documentos que ele mesmo
    enviou.
    """
    documento = sessao.get(Documento, documento_id)
    if documento is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, DOCUMENTO_NAO_ENCONTRADO)

    carregar_acompanhamento_com_acesso(
        sessao, usuario, documento.acompanhamento_id, permitir_parceiro=True
    )
    if usuario.tipo_usuario == TipoUsuario.parceiro and documento.enviado_por_id != usuario.id:
        # O parceiro nem enxerga os documentos de outras pessoas
        raise HTTPException(status.HTTP_404_NOT_FOUND, DOCUMENTO_NAO_ENCONTRADO)

    try:
        resultado = obter_extracao(documento)
    except FileNotFoundError:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND, "Arquivo do documento não encontrado."
        ) from None
    except (ErroFormatoNaoSuportado, ErroArquivoInvalido) as erro:
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, str(erro)) from erro
    except ErroComponenteIndisponivel as erro:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(erro)) from erro

    resposta = TextoDocumentoSaida(
        documento_id=documento.id,
        texto=resultado.texto,
        metodo=resultado.metodo,
        paginas=resultado.paginas,
        confianca_media=resultado.confianca_media,
        aviso=resultado.aviso,
        qualidade=_qualidade_da_foto(documento),
    )
    sessao.commit()
    return resposta


@router.patch("/documents/{documento_id}/review", response_model=DocumentoSaida)
def revisar_documento(
    documento_id: int,
    dados: RevisaoEntrada,
    medico: Usuario = Depends(exigir_tipo(TipoUsuario.medico)),
    sessao: Session = Depends(obter_sessao),
) -> Documento:
    """O médico revisa o documento, com uma observação opcional. Pode revisar de novo para corrigi-la."""
    documento = sessao.get(Documento, documento_id)
    if documento is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Documento não encontrado.")
    acompanhamento = carregar_acompanhamento_com_acesso(sessao, medico, documento.acompanhamento_id)
    garantir_acompanhamento_editavel(acompanhamento)

    documento.status = StatusDocumento.revisado
    documento.observacao_revisao = (dados.observacao_revisao or "").strip() or None
    documento.revisado_em = agora_utc()
    sessao.commit()
    return documento


def _carregar_documento_para_alterar(sessao: Session, usuario: Usuario, documento_id: int) -> Documento:
    """Documento que o usuário pode editar ou excluir, num acompanhamento ativo.

    O médico altera qualquer documento; o parceiro atribuído, só os que ele enviou. Paciente e
    colaborador não alteram documentos (o paciente só envia).
    """
    documento = sessao.get(Documento, documento_id)
    if documento is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, DOCUMENTO_NAO_ENCONTRADO)
    acompanhamento = carregar_acompanhamento_com_acesso(
        sessao, usuario, documento.acompanhamento_id, permitir_parceiro=True
    )

    if usuario.tipo_usuario == TipoUsuario.parceiro and documento.enviado_por_id != usuario.id:
        # O parceiro nem enxerga os documentos de outras pessoas
        raise HTTPException(status.HTTP_404_NOT_FOUND, DOCUMENTO_NAO_ENCONTRADO)
    if usuario.tipo_usuario not in (TipoUsuario.medico, TipoUsuario.parceiro):
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, "Somente o médico ou o parceiro que enviou pode alterar este documento."
        )

    garantir_acompanhamento_editavel(acompanhamento)
    return documento


@router.patch("/documents/{documento_id}", response_model=DocumentoSaida)
def editar_documento(
    documento_id: int,
    dados: DocumentoEdicao,
    usuario: Usuario = Depends(obter_usuario_atual),
    sessao: Session = Depends(obter_sessao),
) -> Documento:
    """Edita título e categoria. O arquivo, a revisão e a solicitação atendida não mudam."""
    documento = _carregar_documento_para_alterar(sessao, usuario, documento_id)
    if dados.titulo is not None:
        documento.titulo = dados.titulo
    if dados.categoria is not None:
        documento.categoria = dados.categoria
    sessao.commit()
    return documento


@router.delete("/documents/{documento_id}", status_code=status.HTTP_204_NO_CONTENT)
def excluir_documento(
    documento_id: int,
    usuario: Usuario = Depends(obter_usuario_atual),
    sessao: Session = Depends(obter_sessao),
) -> None:
    """Exclui o documento e o arquivo dele.

    Se ele atendia uma solicitação e nenhum outro documento a atende, ela volta a ficar pendente.
    """
    documento = _carregar_documento_para_alterar(sessao, usuario, documento_id)
    arquivo = documento.arquivo

    if documento.solicitacao_id is not None:
        solicitacao = sessao.get(Solicitacao, documento.solicitacao_id)
        outro_envio = sessao.scalar(
            select(Documento.id)
            .where(Documento.solicitacao_id == documento.solicitacao_id, Documento.id != documento.id)
            .limit(1)
        )
        if solicitacao is not None and solicitacao.status == StatusSolicitacao.atendida and outro_envio is None:
            solicitacao.reabrir()

    sessao.delete(documento)
    sessao.flush()  # o documento sai antes do arquivo, que ele referencia
    sessao.delete(arquivo)
    sessao.commit()
    # Só depois do commit: se ele falhar, o arquivo continua em disco junto com o registro
    remover_do_disco(arquivo)
