import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../../../app';
import prisma from '../../../config/prisma';
import { crearTrabajadora, tokenDe } from '../../setup/test-helpers';

describe('Cierre de sesión', () => {
  const email = 'ana@example.com';
  const password = 'Password123';
  let trabajadoraId: string;

  beforeEach(async () => {
    await crearTrabajadora(); // El sistema no permite desactivar a la única activa
    const trabajadora = await crearTrabajadora();
    trabajadoraId = trabajadora.id;
    await prisma.user.update({
      where: { id: trabajadora.userId },
      data: { email, password: await bcrypt.hash(password, 4) },
    });
  });

  const entrar = async (clave = password): Promise<string> => {
    const { body } = await request(app)
      .post('/api/auth/login')
      .send({ email, password: clave })
      .expect(200);
    return body.data.token;
  };

  const yo = (token: string) =>
    request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);

  const comoAdmin = async (metodo: 'put' | 'patch', ruta: string, datos: object) =>
    request(app)
      [metodo](ruta)
      .set('Authorization', `Bearer ${await tokenDe('ADMIN')}`)
      .send(datos)
      .expect(200);

  it('invalida el token al cerrar sesión, sin afectar otros dispositivos', async () => {
    const celular = await entrar();
    const computador = await entrar();

    await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${celular}`)
      .expect(200);

    const { body } = await yo(celular).expect(401);
    expect(body.error).toBe('SESSION_REVOKED');
    await yo(computador).expect(200);
  });

  it('cierra todas las sesiones al desactivar a la trabajadora, también si se reactiva', async () => {
    const token = await entrar();
    const ruta = `/api/trabajadoras/${trabajadoraId}/estado`;

    await comoAdmin('patch', ruta, { activa: false });
    await yo(token).expect(401);

    await comoAdmin('patch', ruta, { activa: true });
    await yo(token).expect(401);
    await yo(await entrar()).expect(200);
  });

  it('cierra todas las sesiones al cambiar la contraseña', async () => {
    const token = await entrar();

    await comoAdmin('put', `/api/trabajadoras/${trabajadoraId}`, { password: 'Nueva12345' });

    await yo(token).expect(401);
    await yo(await entrar('Nueva12345')).expect(200);
  });

  it('no cierra la sesión al cambiar solo el nombre', async () => {
    const token = await entrar();

    await comoAdmin('put', `/api/trabajadoras/${trabajadoraId}`, { nombre: 'Ana María' });

    await yo(token).expect(200);
  });

  it('usa el rol actual y no el que tenía al iniciar sesión', async () => {
    const token = await entrar();
    await prisma.user.update({ where: { email }, data: { rol: 'CLIENTE' } });

    await request(app)
      .get('/api/citas')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
  });

  it('rechaza los tokens emitidos antes de este cambio', async () => {
    const { id } = await prisma.user.findUniqueOrThrow({ where: { email } });
    const antiguo = jwt.sign({ userId: id, rol: 'TRABAJADORA' }, process.env.JWT_SECRET!);

    await yo(antiguo).expect(401);
  });

  it('borra los registros vencidos al cerrar otra sesión', async () => {
    await prisma.sesionCerrada.create({
      data: { id: '00000000-0000-4000-8000-000000000001', expiraEn: new Date(0) },
    });

    await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${await entrar()}`)
      .expect(200);

    expect(await prisma.sesionCerrada.count()).toBe(1);
  });
});
