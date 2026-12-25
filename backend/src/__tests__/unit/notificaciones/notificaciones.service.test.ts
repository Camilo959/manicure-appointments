import { NotificacionesService } from '../../../modules/notificaciones/notificaciones.service';
import type { EmailProvider } from '../../../modules/notificaciones/notificaciones.types';

const mockSend = jest.fn();

describe('NotificacionesService', () => {
	let notificacionesService: NotificacionesService;

	beforeEach(() => {
		jest.clearAllMocks();
		const emailProvider: EmailProvider = {
			send: mockSend,
		};
		notificacionesService = new NotificacionesService(emailProvider);
	});

	test('deberia enviar email de cita creada usando Resend', async () => {
		mockSend.mockResolvedValue({ id: 'msg_123' });

		const result = await notificacionesService.enviarCitaCreada({
			destinatario: 'test@example.com',
			nombreDestinatario: 'Cliente Test',
			numeroConfirmacion: 'ABC123',
			nombreTrabajadora: 'Ana',
			fecha: new Date('2099-10-01T10:00:00.000Z'),
			servicios: [{ nombre: 'Manicure', duracion: 45, precio: 15000 }],
			duracionTotal: 45,
			precioTotal: 15000,
			tokenCancelacion: 'token_test',
		});

		expect(mockSend).toHaveBeenCalledWith(
			expect.objectContaining({
				to: 'test@example.com',
				subject: expect.stringContaining('ABC123'),
			})
		);
		expect(result).toMatchObject({
			exito: true,
			idMensaje: 'msg_123',
		});
	});

	test('deberia enviar el recordatorio en hora de Colombia y escapar los datos', async () => {
		mockSend.mockResolvedValue({ id: 'msg_124' });

		await notificacionesService.enviarCitaRecordatorio({
			destinatario: 'test@example.com',
			nombreDestinatario: '<b>Laura</b>',
			numeroConfirmacion: 'ABC123',
			nombreTrabajadora: 'Ana',
			fecha: new Date('2099-10-02T01:30:00.000Z'),
			servicios: ['Manicure', 'Pedicure'],
		});

		const { html } = mockSend.mock.calls[0][0];
		expect(html).toContain('1 de octubre de 2099, 20:30');
		expect(html).toContain('Manicure, Pedicure');
		expect(html).toContain('&lt;b&gt;Laura');
	});

	test('deberia fallar con email invalido sin intentar enviar', async () => {
		const result = await notificacionesService.enviarCitaCreada({
			destinatario: 'correo-invalido',
			nombreDestinatario: 'Cliente Test',
			numeroConfirmacion: 'ABC123',
			nombreTrabajadora: 'Ana',
			fecha: new Date('2099-10-01T10:00:00.000Z'),
			servicios: [{ nombre: 'Manicure', duracion: 45, precio: 15000 }],
			duracionTotal: 45,
			precioTotal: 15000,
			tokenCancelacion: 'token_test',
		});

		expect(mockSend).not.toHaveBeenCalled();
		expect(result).toMatchObject({ exito: false, error: 'Email del destinatario no válido' });
	});
});