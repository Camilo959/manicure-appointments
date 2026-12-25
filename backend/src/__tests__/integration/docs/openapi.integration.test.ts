import { randomUUID } from 'node:crypto';
import request from 'supertest';
import app, { rutasApi } from '../../../app';
import { documentoOpenApi } from '../../../docs/openapi';
import { tokenDe } from '../../setup/test-helpers';

const operaciones = Object.entries(documentoOpenApi.paths).flatMap(([ruta, metodos]) =>
  Object.entries(metodos).map(([metodo, operacion]) => ({
    metodo: metodo as 'get' | 'post' | 'put' | 'patch' | 'delete',
    ruta,
    acceso: operacion['x-acceso'],
  }))
);

describe('Documentación de la API', () => {
  it('publica la página interactiva y el documento OpenAPI', async () => {
    const pagina = await request(app).get('/api/docs/').expect(200);
    expect(pagina.text).toContain('swagger-ui');

    const { body } = await request(app).get('/api/docs/openapi.json').expect(200);
    expect(body).toEqual(JSON.parse(JSON.stringify(documentoOpenApi)));
  });

  it('documenta todas las rutas de la API y ninguna que no exista', () => {
    const reales = rutasApi.flatMap(([prefijo, router]) =>
      router.stack.flatMap(({ route }) =>
        route
          ? route.stack.map(
              ({ method }) =>
                `${method} ${prefijo}${route.path === '/' ? '' : route.path}`.replace(
                  /:(\w+)/g,
                  '{$1}'
                )
            )
          : []
      )
    );

    expect(operaciones.map(({ metodo, ruta }) => `${metodo} ${ruta}`).sort()).toEqual(
      [...new Set(reales)].sort()
    );
  });

  it.each(operaciones)('$metodo $ruta exige el acceso documentado: $acceso', async (operacion) => {
    const { metodo, acceso } = operacion;
    const ruta = operacion.ruta.replace(/\{\w+\}/, randomUUID());
    const estado = async (rol?: 'ADMIN' | 'TRABAJADORA' | 'CLIENTE') => {
      const peticion = request(app)[metodo](ruta);
      if (rol) peticion.set('Authorization', `Bearer ${await tokenDe(rol)}`);
      return (await peticion).status;
    };

    if (acceso === 'publico' || acceso === 'opcional') {
      expect([401, 403]).not.toContain(await estado());
      return;
    }

    expect(await estado()).toBe(401);
    const permisos = {
      ADMIN: ['ADMIN', 'STAFF', 'autenticado'].includes(acceso),
      TRABAJADORA: ['STAFF', 'autenticado'].includes(acceso),
      CLIENTE: ['CLIENTE', 'autenticado'].includes(acceso),
    };
    for (const [rol, permitido] of Object.entries(permisos)) {
      expect([rol, (await estado(rol as keyof typeof permisos)) !== 403]).toEqual([rol, permitido]);
    }
  });
});
