import { readFileSync } from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import app from '../../../app';
import prisma from '../../../config/prisma';
import { crearCita } from '../../setup/test-helpers';

const CANONICO = '+573001112233';

describe('Formato único de teléfono', () => {
  it.each(['3001112233', '573001112233', '+573001112233', ' 3001112233 '])(
    'vincula "%s" al mismo cliente al registrarse',
    async (telefono) => {
      const { id } = await prisma.cliente.create({ data: { nombre: 'Laura', telefono: CANONICO } });

      const { body } = await request(app)
        .post('/api/clientes/register')
        .send({ nombre: 'Laura', telefono, email: 'laura@example.com', password: 'Password123' })
        .expect(201);

      expect(body.cliente).toMatchObject({ id, telefono: CANONICO });
      expect(await prisma.cliente.count()).toBe(1);
    }
  );

  describe('migración de los datos existentes', () => {
    const sql = readFileSync(
      path.resolve(
        __dirname,
        '../../../../prisma/migrations/20261225190000_unificar_telefonos/migration.sql'
      ),
      'utf8'
    );
    const migrar = () => prisma.$executeRawUnsafe(sql);
    const crearUsuario = (email: string) =>
      prisma.user.create({ data: { nombre: 'Laura', email, password: 'hash', rol: 'CLIENTE' } });

    it('une los repetidos en el que tiene cuenta y conserva todas las citas', async () => {
      const antiguo = await prisma.cliente.create({
        data: { nombre: 'Laura', telefono: '+57 300 111 2233', email: 'laura@example.com' },
      });
      const { id: userId } = await crearUsuario('cuenta@example.com');
      const conCuenta = await prisma.cliente.create({
        data: { nombre: 'Laura Gómez', telefono: '3001112233', userId },
      });
      const citas = [
        await crearCita({ clienteId: antiguo.id }),
        await crearCita({ clienteId: conCuenta.id }),
      ];

      await migrar();

      const unidos = await prisma.cliente.findMany({ include: { citas: true } });
      expect(unidos).toHaveLength(1);
      expect(unidos[0]).toMatchObject({
        id: conCuenta.id,
        nombre: 'Laura Gómez',
        telefono: CANONICO,
        email: 'laura@example.com',
        userId,
      });
      expect(unidos[0]?.citas.map((c) => c.id).sort()).toEqual(citas.map((c) => c.id).sort());
    });

    it('sin cuentas conserva el más antiguo y no toca números de otro tipo', async () => {
      const viejo = await prisma.cliente.create({
        data: { nombre: 'Viejo', telefono: '573001112233', createdAt: new Date('2026-01-01') },
      });
      await prisma.cliente.create({ data: { nombre: 'Nuevo', telefono: CANONICO } });
      await prisma.cliente.create({ data: { nombre: 'Fijo', telefono: '6011234567' } });

      await migrar();

      const clientes = await prisma.cliente.findMany({ orderBy: { nombre: 'asc' } });
      expect(clientes).toEqual([
        expect.objectContaining({ nombre: 'Fijo', telefono: '6011234567' }),
        expect.objectContaining({ id: viejo.id, telefono: CANONICO }),
      ]);
    });

    it('se detiene sin cambiar nada si los repetidos tienen cuentas distintas', async () => {
      for (const [email, telefono] of [
        ['a@example.com', CANONICO],
        ['b@example.com', '3001112233'],
      ] as const) {
        const { id: userId } = await crearUsuario(email);
        await prisma.cliente.create({ data: { nombre: 'Laura', telefono, userId } });
      }

      await expect(migrar()).rejects.toThrow(/cuentas distintas/);
      expect(await prisma.cliente.count({ where: { telefono: '3001112233' } })).toBe(1);
    });
  });
});
