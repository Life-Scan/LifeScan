"""Regras do financeiro: tabela de preços, contas a receber, visão geral e relatórios."""

from datetime import date
from decimal import Decimal

from fastapi import HTTPException, status
from sqlalchemy import Select, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.db.base import agora_utc
from app.models.financeiro import (
    FormaPagamento,
    Procedimento,
    Recebimento,
    SituacaoRecebimento,
    StatusRecebimento,
)
from app.models.usuario import TipoUsuario, Usuario
from app.views.financeiro import (
    CancelamentoEntrada,
    FormaResumo,
    Inadimplente,
    PagamentoEntrada,
    PontoSerie,
    ProcedimentoAtualizacao,
    ProcedimentoEntrada,
    RecebimentoAtualizacao,
    RecebimentoEntrada,
    RecebimentoResumo,
    ReceitaPaciente,
    ReceitaProcedimento,
    RelatorioFinanceiro,
    VisaoFinanceira,
)
from app.views.usuario import UsuarioResumo

RECEBIMENTO_NAO_ENCONTRADO = "Recebimento não encontrado."
PROCEDIMENTO_NAO_ENCONTRADO = "Procedimento não encontrado."

MESES_CURTOS = ("jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez")

ROTULOS_FORMA = {
    FormaPagamento.pix: "Pix",
    FormaPagamento.cartao: "Cartão",
    FormaPagamento.dinheiro: "Dinheiro",
    FormaPagamento.transferencia: "Transferência",
    FormaPagamento.boleto: "Boleto",
    FormaPagamento.outro: "Outro",
}

# Ordem fixa das formas de pagamento nas legendas
ORDEM_FORMAS = (
    FormaPagamento.pix,
    FormaPagamento.cartao,
    FormaPagamento.dinheiro,
    FormaPagamento.transferencia,
    FormaPagamento.boleto,
    FormaPagamento.outro,
)

# Quantos itens as listas curtas da visão geral mostram
LIMITE_LISTA_CURTA = 4


def _deslocar_mes(competencia: date, meses: int) -> date:
    total = competencia.year * 12 + (competencia.month - 1) + meses
    ano, mes = divmod(total, 12)
    return date(ano, mes + 1, 1)


def _competencia_atual() -> date:
    hoje = date.today()
    return date(hoje.year, hoje.month, 1)


def _rotulo_mes(competencia: date) -> str:
    return MESES_CURTOS[competencia.month - 1].capitalize()


def _chave_mes(competencia: date) -> str:
    return f"{competencia.year:04d}-{competencia.month:02d}"


def _com_relacoes(consulta: Select) -> Select:
    return consulta.options(
        selectinload(Recebimento.paciente),
        selectinload(Recebimento.procedimento),
    )


def _recebimentos_do_medico(medico: Usuario) -> Select:
    return _com_relacoes(select(Recebimento).where(Recebimento.medico_id == medico.id))


def _soma(sessao: Session, medico: Usuario, *condicoes) -> Decimal:
    total = sessao.scalar(
        select(func.coalesce(func.sum(Recebimento.valor), 0)).where(
            Recebimento.medico_id == medico.id, *condicoes
        )
    )
    return Decimal(total or 0)


def _contagem(sessao: Session, medico: Usuario, *condicoes) -> int:
    return int(
        sessao.scalar(
            select(func.count(Recebimento.id)).where(Recebimento.medico_id == medico.id, *condicoes)
        )
        or 0
    )


# --- Tabela de preços -------------------------------------------------------


def consulta_procedimentos(medico: Usuario, ativo: bool | None, busca: str | None) -> Select:
    consulta = (
        select(Procedimento)
        .where(Procedimento.medico_id == medico.id)
        .options(selectinload(Procedimento.recebimentos))
    )
    if ativo is not None:
        consulta = consulta.where(Procedimento.ativo.is_(ativo))
    termo = busca.strip() if busca else ""
    if termo:
        consulta = consulta.where(Procedimento.nome.icontains(termo, autoescape=True))
    return consulta.order_by(Procedimento.ativo.desc(), Procedimento.nome, Procedimento.id)


def obter_procedimento(sessao: Session, medico: Usuario, procedimento_id: int) -> Procedimento:
    procedimento = sessao.scalar(
        select(Procedimento)
        .where(Procedimento.id == procedimento_id, Procedimento.medico_id == medico.id)
        .options(selectinload(Procedimento.recebimentos))
    )
    if procedimento is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, PROCEDIMENTO_NAO_ENCONTRADO)
    return procedimento


def _garantir_nome_livre(
    sessao: Session, medico: Usuario, nome: str, ignorar_id: int | None = None
) -> None:
    consulta = select(Procedimento.id).where(
        Procedimento.medico_id == medico.id,
        func.lower(Procedimento.nome) == nome.lower(),
    )
    if ignorar_id is not None:
        consulta = consulta.where(Procedimento.id != ignorar_id)
    if sessao.scalar(consulta.limit(1)) is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe um procedimento com esse nome.")


def criar_procedimento(sessao: Session, medico: Usuario, dados: ProcedimentoEntrada) -> Procedimento:
    _garantir_nome_livre(sessao, medico, dados.nome)
    procedimento = Procedimento(
        medico_id=medico.id,
        nome=dados.nome,
        descricao=dados.descricao or None,
        valor=dados.valor,
        duracao_minutos=dados.duracao_minutos,
    )
    sessao.add(procedimento)
    sessao.commit()
    return obter_procedimento(sessao, medico, procedimento.id)


def atualizar_procedimento(
    sessao: Session, medico: Usuario, procedimento_id: int, dados: ProcedimentoAtualizacao
) -> Procedimento:
    procedimento = obter_procedimento(sessao, medico, procedimento_id)
    if dados.nome is not None and dados.nome.lower() != procedimento.nome.lower():
        _garantir_nome_livre(sessao, medico, dados.nome, ignorar_id=procedimento.id)
    for campo in dados.model_fields_set:
        if campo == "descricao":
            procedimento.descricao = dados.descricao or None
        else:
            setattr(procedimento, campo, getattr(dados, campo))
    sessao.commit()
    return obter_procedimento(sessao, medico, procedimento.id)


def excluir_procedimento(sessao: Session, medico: Usuario, procedimento_id: int) -> None:
    procedimento = obter_procedimento(sessao, medico, procedimento_id)
    if procedimento.recebimentos:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Este procedimento já foi usado em recebimentos. Desative-o em vez de excluir.",
        )
    sessao.delete(procedimento)
    sessao.commit()


# --- Recebimentos -----------------------------------------------------------


def consulta_recebimentos(
    medico: Usuario,
    situacao: SituacaoRecebimento | None,
    busca: str | None,
    competencia: date | None,
    inicio: date | None,
    fim: date | None,
    ordem: str,
    forma_pagamento: FormaPagamento | None = None,
) -> Select:
    """Recebimentos do médico. Atrasado é pendente com vencimento no passado."""
    consulta = _recebimentos_do_medico(medico)
    hoje = date.today()
    if situacao is not None:
        if situacao == SituacaoRecebimento.atrasado:
            consulta = consulta.where(
                Recebimento.status == StatusRecebimento.pendente, Recebimento.vencimento < hoje
            )
        elif situacao == SituacaoRecebimento.pendente:
            consulta = consulta.where(
                Recebimento.status == StatusRecebimento.pendente, Recebimento.vencimento >= hoje
            )
        else:
            consulta = consulta.where(Recebimento.status == StatusRecebimento(situacao.value))
    if forma_pagamento is not None:
        consulta = consulta.where(Recebimento.forma_pagamento == forma_pagamento)
    if competencia is not None:
        consulta = consulta.where(Recebimento.competencia == competencia.replace(day=1))
    if inicio is not None:
        consulta = consulta.where(Recebimento.competencia >= inicio.replace(day=1))
    if fim is not None:
        consulta = consulta.where(Recebimento.competencia <= fim.replace(day=1))
    termo = busca.strip() if busca else ""
    if termo:
        consulta = consulta.join(Recebimento.paciente).join(Recebimento.procedimento).where(
            or_(
                Usuario.nome.icontains(termo, autoescape=True),
                Procedimento.nome.icontains(termo, autoescape=True),
            )
        )
    if ordem == "asc":
        return consulta.order_by(Recebimento.vencimento, Recebimento.id)
    return consulta.order_by(Recebimento.vencimento.desc(), Recebimento.id.desc())


def obter_recebimento(sessao: Session, medico: Usuario, recebimento_id: int) -> Recebimento:
    recebimento = sessao.scalar(
        _com_relacoes(
            select(Recebimento).where(
                Recebimento.id == recebimento_id, Recebimento.medico_id == medico.id
            )
        )
    )
    if recebimento is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, RECEBIMENTO_NAO_ENCONTRADO)
    return recebimento


def _paciente_cobravel(sessao: Session, paciente_id: int) -> Usuario:
    paciente = sessao.get(Usuario, paciente_id)
    if paciente is None or paciente.tipo_usuario != TipoUsuario.paciente:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Paciente não encontrado.")
    if not paciente.ativo:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "A conta deste paciente está desativada.")
    return paciente


def _procedimento_para_cobranca(sessao: Session, medico: Usuario, procedimento_id: int) -> Procedimento:
    procedimento = sessao.get(Procedimento, procedimento_id)
    if procedimento is None or procedimento.medico_id != medico.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, PROCEDIMENTO_NAO_ENCONTRADO)
    if not procedimento.ativo:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "Este procedimento está inativo. Ative-o na tabela de preços para usá-lo.",
        )
    return procedimento


def criar_recebimento(sessao: Session, medico: Usuario, dados: RecebimentoEntrada) -> Recebimento:
    _paciente_cobravel(sessao, dados.paciente_id)
    _procedimento_para_cobranca(sessao, medico, dados.procedimento_id)
    pago = dados.status == "pago"
    recebimento = Recebimento(
        medico_id=medico.id,
        paciente_id=dados.paciente_id,
        procedimento_id=dados.procedimento_id,
        competencia=dados.competencia,
        vencimento=dados.vencimento,
        valor=dados.valor,
        status=StatusRecebimento.pago if pago else StatusRecebimento.pendente,
        forma_pagamento=dados.forma_pagamento if pago else None,
        pago_em=date.today() if pago else None,
        observacao=dados.observacao or None,
        criado_por_id=medico.id,
    )
    sessao.add(recebimento)
    sessao.commit()
    return obter_recebimento(sessao, medico, recebimento.id)


def atualizar_recebimento(
    sessao: Session, medico: Usuario, recebimento_id: int, dados: RecebimentoAtualizacao
) -> Recebimento:
    recebimento = obter_recebimento(sessao, medico, recebimento_id)
    if recebimento.status == StatusRecebimento.pago:
        raise HTTPException(status.HTTP_409_CONFLICT, "Um recebimento já pago não pode ser editado.")
    if recebimento.status == StatusRecebimento.cancelado:
        raise HTTPException(status.HTTP_409_CONFLICT, "Um recebimento cancelado não pode ser editado.")
    if "paciente_id" in dados.model_fields_set and dados.paciente_id != recebimento.paciente_id:
        _paciente_cobravel(sessao, dados.paciente_id)
    if "procedimento_id" in dados.model_fields_set and dados.procedimento_id != recebimento.procedimento_id:
        _procedimento_para_cobranca(sessao, medico, dados.procedimento_id)
    for campo in dados.model_fields_set:
        if campo == "observacao":
            recebimento.observacao = dados.observacao or None
        else:
            setattr(recebimento, campo, getattr(dados, campo))
    sessao.commit()
    sessao.expire(recebimento, ["paciente", "procedimento"])
    return obter_recebimento(sessao, medico, recebimento.id)


def registrar_pagamento(
    sessao: Session, medico: Usuario, recebimento_id: int, dados: PagamentoEntrada
) -> Recebimento:
    recebimento = obter_recebimento(sessao, medico, recebimento_id)
    if recebimento.status == StatusRecebimento.pago:
        raise HTTPException(status.HTTP_409_CONFLICT, "Este recebimento já foi pago.")
    if recebimento.status == StatusRecebimento.cancelado:
        raise HTTPException(status.HTTP_409_CONFLICT, "Um recebimento cancelado não pode ser pago.")
    pago_em = dados.pago_em or date.today()
    if pago_em > date.today():
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "A data do pagamento não pode ser futura.")
    recebimento.status = StatusRecebimento.pago
    recebimento.forma_pagamento = dados.forma_pagamento
    recebimento.pago_em = pago_em
    sessao.commit()
    return obter_recebimento(sessao, medico, recebimento.id)


def cancelar_recebimento(
    sessao: Session,
    medico: Usuario,
    recebimento_id: int,
    dados: CancelamentoEntrada | None = None,
) -> Recebimento:
    recebimento = obter_recebimento(sessao, medico, recebimento_id)
    if recebimento.status == StatusRecebimento.pago:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Um recebimento já pago não pode ser cancelado."
        )
    if recebimento.status == StatusRecebimento.cancelado:
        raise HTTPException(status.HTTP_409_CONFLICT, "Este recebimento já está cancelado.")
    recebimento.status = StatusRecebimento.cancelado
    recebimento.motivo_cancelamento = (dados.motivo or None) if dados else None
    sessao.commit()
    return obter_recebimento(sessao, medico, recebimento.id)


def listar_pacientes_cobraveis(sessao: Session, busca: str | None) -> list[Usuario]:
    consulta = select(Usuario).where(
        Usuario.tipo_usuario == TipoUsuario.paciente, Usuario.ativo.is_(True)
    )
    termo = busca.strip() if busca else ""
    if termo:
        consulta = consulta.where(
            or_(
                Usuario.nome.icontains(termo, autoescape=True),
                Usuario.email.icontains(termo, autoescape=True),
            )
        )
    return list(sessao.scalars(consulta.order_by(Usuario.nome, Usuario.id).limit(100)))


# --- Visão geral -------------------------------------------------------------


def _formas_do_periodo(sessao: Session, medico: Usuario, inicio: date, fim: date) -> list[FormaResumo]:
    linhas = sessao.execute(
        select(Recebimento.forma_pagamento, func.sum(Recebimento.valor))
        .where(
            Recebimento.medico_id == medico.id,
            Recebimento.status == StatusRecebimento.pago,
            Recebimento.competencia >= inicio,
            Recebimento.competencia <= fim,
        )
        .group_by(Recebimento.forma_pagamento)
    ).all()
    valores = {forma: Decimal(total or 0) for forma, total in linhas if forma is not None}
    total = sum(valores.values(), Decimal("0"))
    resumos = []
    for forma in ORDEM_FORMAS:
        valor = valores.get(forma, Decimal("0"))
        if valor <= 0:
            continue
        resumos.append(
            FormaResumo(
                forma=forma,
                rotulo=ROTULOS_FORMA[forma],
                valor=float(valor),
                percentual=round(float(valor / total * 100), 1) if total else 0.0,
            )
        )
    return resumos


def _resumo(recebimento: Recebimento) -> RecebimentoResumo:
    return RecebimentoResumo.model_validate(recebimento)


def montar_visao(sessao: Session, medico: Usuario, competencia: date | None) -> VisaoFinanceira:
    mes = (competencia or _competencia_atual()).replace(day=1)
    inicio_mes = mes
    hoje = date.today()

    recebido = _soma(
        sessao,
        medico,
        Recebimento.status == StatusRecebimento.pago,
        Recebimento.competencia == inicio_mes,
    )
    pagos_no_mes = _contagem(
        sessao,
        medico,
        Recebimento.status == StatusRecebimento.pago,
        Recebimento.competencia == inicio_mes,
    )
    a_receber = _soma(sessao, medico, Recebimento.status == StatusRecebimento.pendente)
    em_atraso = _soma(
        sessao,
        medico,
        Recebimento.status == StatusRecebimento.pendente,
        Recebimento.vencimento < hoje,
    )
    atrasados = _contagem(
        sessao,
        medico,
        Recebimento.status == StatusRecebimento.pendente,
        Recebimento.vencimento < hoje,
    )
    pendentes = _contagem(sessao, medico, Recebimento.status == StatusRecebimento.pendente)

    anterior = _soma(
        sessao,
        medico,
        Recebimento.status == StatusRecebimento.pago,
        Recebimento.competencia == _deslocar_mes(inicio_mes, -1),
    )
    variacao = round(float((recebido - anterior) / anterior * 100), 1) if anterior > 0 else None

    serie = []
    for deslocamento in range(-5, 1):
        referencia = _deslocar_mes(inicio_mes, deslocamento)
        serie.append(
            PontoSerie(
                competencia=_chave_mes(referencia),
                rotulo=_rotulo_mes(referencia),
                valor=float(
                    _soma(
                        sessao,
                        medico,
                        Recebimento.status == StatusRecebimento.pago,
                        Recebimento.competencia == referencia,
                    )
                ),
            )
        )

    proximos = sessao.scalars(
        _recebimentos_do_medico(medico)
        .where(
            Recebimento.status == StatusRecebimento.pendente,
            Recebimento.vencimento >= hoje,
        )
        .order_by(Recebimento.vencimento, Recebimento.id)
        .limit(LIMITE_LISTA_CURTA)
    ).all()

    ultimos = sessao.scalars(
        _recebimentos_do_medico(medico)
        .where(Recebimento.status == StatusRecebimento.pago)
        .order_by(Recebimento.pago_em.desc(), Recebimento.id.desc())
        .limit(LIMITE_LISTA_CURTA)
    ).all()

    return VisaoFinanceira(
        competencia=_chave_mes(mes),
        atualizado_em=agora_utc(),
        recebido=float(recebido),
        a_receber=float(a_receber),
        em_atraso=float(em_atraso),
        ticket_medio=float(recebido / pagos_no_mes) if pagos_no_mes else 0.0,
        variacao_recebido=variacao,
        atrasados=atrasados,
        pendentes=pendentes,
        serie=serie,
        formas=_formas_do_periodo(sessao, medico, inicio_mes, mes),
        proximos_vencimentos=[_resumo(item) for item in proximos],
        ultimos_recebimentos=[_resumo(item) for item in ultimos],
    )


# --- Relatórios --------------------------------------------------------------


def montar_relatorio(
    sessao: Session, medico: Usuario, inicio: date | None, fim: date | None
) -> RelatorioFinanceiro:
    hoje = date.today()
    fim_mes = (fim or hoje).replace(day=1)
    inicio_mes = (inicio or _deslocar_mes(fim_mes, -5)).replace(day=1)
    if inicio_mes > fim_mes:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "O início do período deve vir antes do fim."
        )

    receita = _soma(
        sessao,
        medico,
        Recebimento.status == StatusRecebimento.pago,
        Recebimento.competencia >= inicio_mes,
        Recebimento.competencia <= fim_mes,
    )
    meses_no_periodo = (fim_mes.year - inicio_mes.year) * 12 + (fim_mes.month - inicio_mes.month) + 1
    inicio_anterior = _deslocar_mes(inicio_mes, -meses_no_periodo)
    fim_anterior = _deslocar_mes(inicio_mes, -1)
    receita_anterior = _soma(
        sessao,
        medico,
        Recebimento.status == StatusRecebimento.pago,
        Recebimento.competencia >= inicio_anterior,
        Recebimento.competencia <= fim_anterior,
    )
    variacao_receita = (
        round(float((receita - receita_anterior) / receita_anterior * 100), 1)
        if receita_anterior > 0
        else None
    )
    atendimentos = _contagem(
        sessao,
        medico,
        Recebimento.status == StatusRecebimento.pago,
        Recebimento.competencia >= inicio_mes,
        Recebimento.competencia <= fim_mes,
    )

    linhas = sessao.execute(
        select(Procedimento.nome, func.count(Recebimento.id), func.sum(Recebimento.valor))
        .join(Recebimento, Recebimento.procedimento_id == Procedimento.id)
        .where(
            Recebimento.medico_id == medico.id,
            Recebimento.status == StatusRecebimento.pago,
            Recebimento.competencia >= inicio_mes,
            Recebimento.competencia <= fim_mes,
        )
        .group_by(Procedimento.id, Procedimento.nome)
        .order_by(func.sum(Recebimento.valor).desc())
    ).all()

    linhas_pacientes = sessao.execute(
        select(
            Usuario.id,
            Usuario.nome,
            Usuario.email,
            func.count(Recebimento.id),
            func.sum(Recebimento.valor),
        )
        .join(Recebimento, Recebimento.paciente_id == Usuario.id)
        .where(
            Recebimento.medico_id == medico.id,
            Recebimento.status == StatusRecebimento.pago,
            Recebimento.competencia >= inicio_mes,
            Recebimento.competencia <= fim_mes,
        )
        .group_by(Usuario.id, Usuario.nome, Usuario.email)
        .order_by(func.sum(Recebimento.valor).desc(), Usuario.nome)
    ).all()

    inadimplentes = sessao.scalars(
        _recebimentos_do_medico(medico)
        .where(
            Recebimento.status == StatusRecebimento.pendente,
            Recebimento.vencimento < hoje,
        )
        .order_by(Recebimento.vencimento, Recebimento.id)
    ).all()
    inadimplencia = sum((item.valor for item in inadimplentes), Decimal("0"))

    return RelatorioFinanceiro(
        inicio=inicio_mes,
        fim=fim_mes,
        receita_total=float(receita),
        receita_anterior=float(receita_anterior),
        variacao_receita=variacao_receita,
        atendimentos=atendimentos,
        ticket_medio=float(receita / atendimentos) if atendimentos else 0.0,
        inadimplencia=float(inadimplencia),
        percentual_inadimplencia=(
            round(float(inadimplencia / receita * 100), 1) if receita > 0 else 0.0
        ),
        por_procedimento=[
            ReceitaProcedimento(procedimento=nome, quantidade=int(quantidade), valor=float(total or 0))
            for nome, quantidade, total in linhas
        ],
        por_paciente=[
            ReceitaPaciente(
                paciente=UsuarioResumo(id=uid, nome=nome, email=email),
                quantidade=int(quantidade),
                valor=float(total or 0),
            )
            for uid, nome, email, quantidade, total in linhas_pacientes
        ],
        formas=_formas_do_periodo(sessao, medico, inicio_mes, fim_mes),
        inadimplentes=[
            Inadimplente(
                id=item.id,
                paciente=item.paciente,
                procedimento=item.procedimento_nome,
                vencimento=item.vencimento,
                valor=float(item.valor),
                dias=item.dias_atraso,
            )
            for item in inadimplentes
        ],
    )
