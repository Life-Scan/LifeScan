"""Financeiro do médico: tabela de preços, contas a receber, visão geral e relatórios.

As regras ficam em services/financeiro.py; aqui só entra e sai HTTP.
O financeiro é exclusivo do médico: colaboradores cuidam da agenda, não da receita.
"""

from datetime import date
from typing import Literal

from fastapi import APIRouter, Body, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.deps import exigir_tipo
from app.db.sessao import obter_sessao
from app.models.financeiro import FormaPagamento, Procedimento, Recebimento, SituacaoRecebimento
from app.models.usuario import TipoUsuario, Usuario
from app.services import financeiro as servico
from app.views.financeiro import (
    CancelamentoEntrada,
    PacienteCobravel,
    PagamentoEntrada,
    ProcedimentoAtualizacao,
    ProcedimentoEntrada,
    ProcedimentoSaida,
    RecebimentoAtualizacao,
    RecebimentoEntrada,
    RecebimentoSaida,
    RelatorioFinanceiro,
    VisaoFinanceira,
)
from app.views.paginacao import Pagina, Paginacao, paginar

router = APIRouter(prefix="/finance", tags=["Financeiro"])

exigir_medico = exigir_tipo(TipoUsuario.medico)


@router.get("/patients", response_model=list[PacienteCobravel])
def listar_pacientes_cobraveis(
    busca: str | None = Query(None, max_length=255, description="Parte do nome ou email"),
    _: Usuario = Depends(exigir_medico),
    sessao: Session = Depends(obter_sessao),
):
    """Pacientes ativos que podem receber um lançamento manual."""
    return servico.listar_pacientes_cobraveis(sessao, busca)


@router.get("/procedures", response_model=list[ProcedimentoSaida])
def listar_procedimentos(
    ativo: bool | None = Query(None, description="Só ativos (true) ou só inativos (false)"),
    busca: str | None = Query(None, max_length=255),
    medico: Usuario = Depends(exigir_medico),
    sessao: Session = Depends(obter_sessao),
):
    return list(sessao.scalars(servico.consulta_procedimentos(medico, ativo, busca)).unique())


@router.post("/procedures", response_model=ProcedimentoSaida, status_code=status.HTTP_201_CREATED)
def criar_procedimento(
    dados: ProcedimentoEntrada,
    medico: Usuario = Depends(exigir_medico),
    sessao: Session = Depends(obter_sessao),
) -> Procedimento:
    return servico.criar_procedimento(sessao, medico, dados)


@router.patch("/procedures/{procedimento_id}", response_model=ProcedimentoSaida)
def atualizar_procedimento(
    procedimento_id: int,
    dados: ProcedimentoAtualizacao,
    medico: Usuario = Depends(exigir_medico),
    sessao: Session = Depends(obter_sessao),
) -> Procedimento:
    return servico.atualizar_procedimento(sessao, medico, procedimento_id, dados)


@router.delete("/procedures/{procedimento_id}", status_code=status.HTTP_204_NO_CONTENT)
def excluir_procedimento(
    procedimento_id: int,
    medico: Usuario = Depends(exigir_medico),
    sessao: Session = Depends(obter_sessao),
):
    """Só exclui procedimento nunca usado; com histórico, desative-o."""
    servico.excluir_procedimento(sessao, medico, procedimento_id)


@router.get("/receivables", response_model=Pagina[RecebimentoSaida] | list[RecebimentoSaida])
def listar_recebimentos(
    situacao: SituacaoRecebimento | None = Query(None, description="pendente, pago, atrasado ou cancelado"),
    forma_pagamento: FormaPagamento | None = Query(None, description="Filtrar pela forma de pagamento"),
    busca: str | None = Query(None, max_length=255, description="Paciente ou procedimento"),
    competencia: date | None = Query(None, description="Primeiro dia do mês de referência"),
    inicio: date | None = Query(None),
    fim: date | None = Query(None),
    ordem: Literal["asc", "desc"] = Query("desc", description="asc: vencimento mais antigo primeiro"),
    paginacao: Paginacao = Depends(),
    medico: Usuario = Depends(exigir_medico),
    sessao: Session = Depends(obter_sessao),
):
    consulta = servico.consulta_recebimentos(
        medico, situacao, busca, competencia, inicio, fim, ordem, forma_pagamento
    )
    return paginar(sessao, consulta, paginacao)


@router.post("/receivables", response_model=RecebimentoSaida, status_code=status.HTTP_201_CREATED)
def criar_recebimento(
    dados: RecebimentoEntrada,
    medico: Usuario = Depends(exigir_medico),
    sessao: Session = Depends(obter_sessao),
) -> Recebimento:
    return servico.criar_recebimento(sessao, medico, dados)


@router.patch("/receivables/{recebimento_id}", response_model=RecebimentoSaida)
def atualizar_recebimento(
    recebimento_id: int,
    dados: RecebimentoAtualizacao,
    medico: Usuario = Depends(exigir_medico),
    sessao: Session = Depends(obter_sessao),
) -> Recebimento:
    return servico.atualizar_recebimento(sessao, medico, recebimento_id, dados)


@router.post("/receivables/{recebimento_id}/payment", response_model=RecebimentoSaida)
def registrar_pagamento(
    recebimento_id: int,
    dados: PagamentoEntrada,
    medico: Usuario = Depends(exigir_medico),
    sessao: Session = Depends(obter_sessao),
) -> Recebimento:
    return servico.registrar_pagamento(sessao, medico, recebimento_id, dados)


@router.post("/receivables/{recebimento_id}/cancellation", response_model=RecebimentoSaida)
def cancelar_recebimento(
    recebimento_id: int,
    dados: CancelamentoEntrada | None = Body(default=None),
    medico: Usuario = Depends(exigir_medico),
    sessao: Session = Depends(obter_sessao),
) -> Recebimento:
    """Cancela um lançamento ainda não pago (o valor sai das cobranças e do relatório)."""
    return servico.cancelar_recebimento(sessao, medico, recebimento_id, dados)


@router.get("/overview", response_model=VisaoFinanceira)
def obter_visao_geral(
    competencia: date | None = Query(None, description="Mês de referência (padrão: mês atual)"),
    medico: Usuario = Depends(exigir_medico),
    sessao: Session = Depends(obter_sessao),
):
    return servico.montar_visao(sessao, medico, competencia)


@router.get("/reports", response_model=RelatorioFinanceiro)
def obter_relatorio(
    inicio: date | None = Query(None),
    fim: date | None = Query(None),
    medico: Usuario = Depends(exigir_medico),
    sessao: Session = Depends(obter_sessao),
):
    """Receita, atendimentos, formas de pagamento e inadimplência do período (padrão: 6 meses)."""
    return servico.montar_relatorio(sessao, medico, inicio, fim)
