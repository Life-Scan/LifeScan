/** Agenda de consultas (médico e colaboradores; o paciente só lista as próprias). */
import { api, dados } from '../api/cliente'

export const listarAgendamentos = (parametros) => dados(api.get('/appointments', { params: parametros }))
export const listarPacientesAgendaveis = (parametros) => dados(api.get('/appointments/patients', { params: parametros }))
export const listarAcompanhamentosAgendaveis = (pacienteId) => dados(api.get(`/appointments/patients/${pacienteId}/follow-ups`))
export const agendarConsulta = (agendamento) => dados(api.post('/appointments', agendamento))
export const remarcarConsulta = (id, alteracoes) => dados(api.patch(`/appointments/${id}`, alteracoes))
export const alterarStatusAgendamento = (id, status) => dados(api.patch(`/appointments/${id}/status`, { status }))
