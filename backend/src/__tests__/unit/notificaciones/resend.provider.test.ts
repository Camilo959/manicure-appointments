import { ResendEmailProvider } from '../../../modules/notificaciones/resend.provider';

const send = jest.fn();
jest.mock('resend', () => ({
  Resend: jest.fn(() => ({ emails: { send } })),
}));

describe('ResendEmailProvider', () => {
  const email = { from: 'a@example.com', to: 'b@example.com', subject: 'Hola', html: '<p></p>' };

  it('devuelve el id del mensaje enviado', async () => {
    send.mockResolvedValue({ data: { id: 'msg_1' }, error: null });

    await expect(new ResendEmailProvider('key').send(email)).resolves.toEqual({ id: 'msg_1' });
  });

  it('falla si Resend rechaza el envío', async () => {
    send.mockResolvedValue({ data: null, error: { message: 'Dominio no verificado' } });

    await expect(new ResendEmailProvider('key').send(email)).rejects.toThrow(
      'Dominio no verificado'
    );
  });
});
