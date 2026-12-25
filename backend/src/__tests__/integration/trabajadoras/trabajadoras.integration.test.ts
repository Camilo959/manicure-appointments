import request from 'supertest';
import app from '../../../app';
import prisma from '../../../config/prisma';
import { crearTrabajadora, tokenDe } from '../../setup/test-helpers';

describe('Trabajadoras', () => {
  describe('PATCH /api/trabajadoras/:id/estado', () => {
    const cambiarEstado = async (id: string, activa: boolean) =>
      request(app)
        .patch(`/api/trabajadoras/${id}/estado`)
        .set('Authorization', `Bearer ${await tokenDe('ADMIN')}`)
        .send({ activa });

    it('desactiva y reactiva a la trabajadora junto con su usuario', async () => {
      await crearTrabajadora(); // El sistema no permite desactivar a la única activa
      const { id } = await crearTrabajadora();
      const estado = () =>
        prisma.trabajadora.findUniqueOrThrow({
          where: { id },
          select: { activa: true, user: { select: { activo: true } } },
        });

      expect((await cambiarEstado(id, false)).status).toBe(200);
      expect(await estado()).toEqual({ activa: false, user: { activo: false } });

      expect((await cambiarEstado(id, true)).status).toBe(200);
      expect(await estado()).toEqual({ activa: true, user: { activo: true } });
    });
  });
});
