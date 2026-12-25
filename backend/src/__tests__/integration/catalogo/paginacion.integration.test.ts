import request from 'supertest';
import app from '../../../app';
import prisma from '../../../config/prisma';
import { crearCita, crearServicio, crearTrabajadora, tokenDe, tokenPara } from '../../setup/test-helpers';

type Elemento = { id: string };

describe('Paginación de los listados', () => {
  const crearCliente = async () => {
    const user = await prisma.user.create({
      data: { nombre: 'Laura', email: 'laura@example.com', password: 'hash', rol: 'CLIENTE' },
    });
    const { id } = await prisma.cliente.create({
      data: { nombre: 'Laura', telefono: '3001112233', userId: user.id },
    });
    return { id, token: tokenPara(user) };
  };

  /** Crea tres elementos y devuelve la ruta, el token y dónde está el listado */
  const casos = {
    servicios: async () => {
      for (let i = 0; i < 3; i++) await crearServicio();
      return { ruta: '/api/servicios', token: undefined, leer: (body: any) => body };
    },
    trabajadoras: async () => {
      for (let i = 0; i < 3; i++) await crearTrabajadora();
      return { ruta: '/api/trabajadoras', token: undefined, leer: (body: any) => body };
    },
    dias: async () => {
      await prisma.diaBloqueado.createMany({
        data: ['2027-01-01', '2027-01-11', '2027-03-22'].map((dia) => ({ fecha: new Date(dia) })),
      });
      return {
        ruta: '/api/dias-bloqueados',
        token: await tokenDe('TRABAJADORA'),
        leer: (body: any) => body.data,
      };
    },
    citas: async () => {
      const { id: clienteId, token } = await crearCliente();
      for (let i = 0; i < 3; i++) await crearCita({ clienteId });
      return { ruta: '/api/clientes/me/citas', token, leer: (body: any) => body.data };
    },
  };

  it.each(Object.keys(casos) as (keyof typeof casos)[])(
    'reparte %s en páginas sin repetir ni omitir',
    async (clave) => {
      const { ruta, token, leer } = await casos[clave]();
      const pedir = async (consulta: string) => {
        const peticion = request(app).get(`${ruta}?${consulta}`);
        if (token) peticion.set('Authorization', `Bearer ${token}`);
        return peticion;
      };

      const primera = leer((await pedir('limite=2')).body);
      const segunda = leer((await pedir('limite=2&pagina=2')).body);

      expect(primera).toMatchObject({ total: 3, pagina: 1, limite: 2 });
      expect(segunda).toMatchObject({ total: 3, pagina: 2, limite: 2 });
      expect(primera[clave]).toHaveLength(2);
      expect(segunda[clave]).toHaveLength(1);
      const ids = [...primera[clave], ...segunda[clave]].map(({ id }: Elemento) => id);
      expect(new Set(ids).size).toBe(3);

      expect((await pedir('limite=101')).status).toBe(400);
      expect((await pedir('pagina=0')).status).toBe(400);
      expect((await pedir('pagina=9007199254740991')).status).toBe(400);
    }
  );

  it('permite omitir los días bloqueados anteriores a una fecha', async () => {
    const { ruta, token } = await casos.dias();

    const { body } = await request(app)
      .get(`${ruta}?desde=2027-01-11`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(body.data.dias.map(({ fecha }: { fecha: string }) => fecha)).toEqual([
      '2027-01-11',
      '2027-03-22',
    ]);
  });
});
