import { z, type ZodObject, type ZodType } from 'zod';
import { loginSchema } from '../modules/auth/auth.validation';
import {
  agendarCitaPublicaSchema,
  cancelarCitaPorTokenSchema,
  cancelarCitaSchema,
  confirmarCitaSchema,
  listarCitasSchema,
  obtenerCitaSchema,
  registrarResultadoSchema,
  reprogramarCitaSchema,
} from '../modules/citas/cita.validation';
import {
  actualizarClienteSchema,
  listarClientesSchema,
  obtenerClienteSchema,
  registrarClienteSchema,
} from '../modules/clientes/cliente.validation';
import {
  crearDiaBloqueadoSchema,
  eliminarDiaBloqueadoSchema,
  listarDiasBloqueadosSchema,
} from '../modules/dias-bloqueados/dia-bloqueado.validation';
import { consultarEstadisticasSchema } from '../modules/estadisticas/estadistica.validation';
import {
  actualizarServicioSchema,
  cambiarEstadoServicioSchema,
  crearServicioSchema,
  obtenerServicioPorIdSchema,
} from '../modules/servicios/servicio.validation';
import {
  actualizarTrabajadoraSchema,
  cambiarEstadoTrabajadoraSchema,
  crearTrabajadoraSchema,
  eliminarTrabajadoraSchema,
  obtenerTrabajadoraPorIdSchema,
} from '../modules/trabajadoras/trabajadora.validation';
import { crearUsuarioStaffSchema } from '../modules/usuarios/usuario.validation';
import { consultarDisponibilidadSchema } from '../types/disponibilidad.types';
import { paginacionSchema } from '../utils/paginacion.utils';

/** `opcional`: público, pero un token del personal muestra más datos */
type Acceso = 'publico' | 'opcional' | 'autenticado' | 'CLIENTE' | 'STAFF' | 'ADMIN';

interface Operacion {
  resumen: string;
  acceso: Acceso;
  /** Esquema con `params` y `body`, el mismo que usa `validate` en la ruta */
  esquema?: ZodObject;
  /** Esquema de los parámetros de consulta */
  consulta?: ZodType;
  exito?: 201;
  /** Respuestas de error propias, además de las que se deducen del acceso */
  errores?: Record<number, string>;
}

const LIMITE = { 429: 'Demasiadas solicitudes desde la misma IP' };

/**
 * Rutas de la API. Los datos de entrada salen de los esquemas Zod, así que no hay
 * que repetirlos. Un test falla si falta una ruta o si el acceso no coincide.
 */
const RUTAS: Record<string, Record<string, Operacion>> = {
  Autenticación: {
    'POST /api/auth/login': {
      resumen: 'Iniciar sesión',
      acceso: 'publico',
      esquema: loginSchema,
      errores: { 401: 'Credenciales incorrectas', ...LIMITE },
    },
    'GET /api/auth/me': { resumen: 'Usuario actual', acceso: 'autenticado' },
    'POST /api/auth/logout': {
      resumen: 'Cerrar la sesión de este dispositivo',
      acceso: 'autenticado',
    },
  },
  Citas: {
    'POST /api/citas': {
      resumen: 'Agendar una cita',
      acceso: 'publico',
      esquema: agendarCitaPublicaSchema,
      exito: 201,
      errores: { 409: 'El horario ya está ocupado', ...LIMITE },
    },
    'GET /api/citas': {
      resumen: 'Listar citas',
      acceso: 'STAFF',
      consulta: listarCitasSchema,
    },
    'GET /api/citas/{id}': {
      resumen: 'Obtener una cita',
      acceso: 'STAFF',
      esquema: obtenerCitaSchema,
    },
    'PATCH /api/citas/{id}/confirmar': {
      resumen: 'Confirmar una cita',
      acceso: 'STAFF',
      esquema: confirmarCitaSchema,
    },
    'PATCH /api/citas/{id}/cancelar': {
      resumen: 'Cancelar una cita desde el salón',
      acceso: 'STAFF',
      esquema: cancelarCitaSchema,
    },
    'PATCH /api/citas/{id}/reprogramar': {
      resumen: 'Mover una cita a otra fecha, hora o trabajadora',
      acceso: 'STAFF',
      esquema: reprogramarCitaSchema,
      errores: { 409: 'El horario ya está ocupado' },
    },
    'PATCH /api/citas/{id}/completar': {
      resumen: 'Marcar una cita como completada',
      acceso: 'STAFF',
      esquema: registrarResultadoSchema,
    },
    'PATCH /api/citas/{id}/no-asistio': {
      resumen: 'Marcar que el cliente no asistió',
      acceso: 'STAFF',
      esquema: registrarResultadoSchema,
    },
    'PATCH /api/citas/cancelar/{token}': {
      resumen: 'Cancelar con el enlace del email (24 h de anticipación)',
      acceso: 'publico',
      esquema: cancelarCitaPorTokenSchema,
      errores: LIMITE,
    },
    'GET /api/disponibilidad': {
      resumen: 'Consultar los horarios disponibles',
      acceso: 'publico',
      consulta: consultarDisponibilidadSchema,
    },
  },
  Clientes: {
    'POST /api/clientes/register': {
      resumen: 'Crear una cuenta de cliente',
      acceso: 'publico',
      esquema: registrarClienteSchema,
      exito: 201,
      errores: { 409: 'El email o el teléfono ya tienen cuenta', ...LIMITE },
    },
    'GET /api/clientes/me': { resumen: 'Mi perfil', acceso: 'CLIENTE' },
    'GET /api/clientes/me/citas': {
      resumen: 'Mi historial de citas',
      acceso: 'CLIENTE',
      consulta: paginacionSchema,
    },
    'GET /api/clientes': {
      resumen: 'Listar y buscar clientes',
      acceso: 'STAFF',
      consulta: listarClientesSchema,
    },
    'GET /api/clientes/{id}': {
      resumen: 'Obtener un cliente',
      acceso: 'STAFF',
      esquema: obtenerClienteSchema,
    },
    'GET /api/clientes/{id}/citas': {
      resumen: 'Historial de citas de un cliente',
      acceso: 'STAFF',
      esquema: obtenerClienteSchema,
      consulta: paginacionSchema,
    },
    'PATCH /api/clientes/{id}': {
      resumen: 'Corregir los datos de contacto de un cliente',
      acceso: 'STAFF',
      esquema: actualizarClienteSchema,
      errores: { 409: 'El teléfono es de otro cliente' },
    },
  },
  Servicios: {
    'GET /api/servicios': {
      resumen: 'Listar servicios (los inactivos, solo para ADMIN)',
      acceso: 'opcional',
      consulta: paginacionSchema,
    },
    'POST /api/servicios': {
      resumen: 'Crear un servicio',
      acceso: 'ADMIN',
      esquema: crearServicioSchema,
      exito: 201,
      errores: { 409: 'Ya existe un servicio con ese nombre' },
    },
    'GET /api/servicios/{id}': {
      resumen: 'Obtener un servicio',
      acceso: 'STAFF',
      esquema: obtenerServicioPorIdSchema,
    },
    'PUT /api/servicios/{id}': {
      resumen: 'Actualizar un servicio',
      acceso: 'ADMIN',
      esquema: actualizarServicioSchema,
      errores: { 409: 'Ya existe un servicio con ese nombre' },
    },
    'PATCH /api/servicios/{id}/estado': {
      resumen: 'Activar o desactivar un servicio',
      acceso: 'ADMIN',
      esquema: cambiarEstadoServicioSchema,
      errores: { 409: 'El servicio tiene citas futuras' },
    },
  },
  Personal: {
    'POST /api/usuarios': {
      resumen: 'Crear un usuario del personal',
      acceso: 'ADMIN',
      esquema: crearUsuarioStaffSchema,
      exito: 201,
      errores: { 409: 'El email ya está registrado' },
    },
    'GET /api/trabajadoras': {
      resumen: 'Listar trabajadoras (solo id y nombre para el público)',
      acceso: 'opcional',
      consulta: paginacionSchema,
    },
    'POST /api/trabajadoras': {
      resumen: 'Crear una trabajadora (preferir POST /api/usuarios)',
      acceso: 'ADMIN',
      esquema: crearTrabajadoraSchema,
      exito: 201,
      errores: { 409: 'El email ya está registrado' },
    },
    'GET /api/trabajadoras/{id}': {
      resumen: 'Obtener una trabajadora',
      acceso: 'ADMIN',
      esquema: obtenerTrabajadoraPorIdSchema,
    },
    'PUT /api/trabajadoras/{id}': {
      resumen: 'Actualizar una trabajadora',
      acceso: 'ADMIN',
      esquema: actualizarTrabajadoraSchema,
      errores: { 409: 'El email ya está registrado' },
    },
    'PATCH /api/trabajadoras/{id}/estado': {
      resumen: 'Activar o desactivar a una trabajadora',
      acceso: 'ADMIN',
      esquema: cambiarEstadoTrabajadoraSchema,
    },
    'DELETE /api/trabajadoras/{id}': {
      resumen: 'Desactivar a una trabajadora',
      acceso: 'ADMIN',
      esquema: eliminarTrabajadoraSchema,
    },
  },
  Agenda: {
    'GET /api/dias-bloqueados': {
      resumen: 'Listar días bloqueados',
      acceso: 'STAFF',
      consulta: listarDiasBloqueadosSchema,
    },
    'POST /api/dias-bloqueados': {
      resumen: 'Bloquear un día',
      acceso: 'ADMIN',
      esquema: crearDiaBloqueadoSchema,
      exito: 201,
      errores: { 409: 'El día ya está bloqueado' },
    },
    'DELETE /api/dias-bloqueados/{id}': {
      resumen: 'Desbloquear un día',
      acceso: 'ADMIN',
      esquema: eliminarDiaBloqueadoSchema,
    },
  },
  Estadísticas: {
    'GET /api/estadisticas': {
      resumen: 'Citas e ingresos de un periodo (por defecto, el mes actual)',
      acceso: 'ADMIN',
      consulta: consultarEstadisticasSchema,
    },
  },
};

const ACCESOS: Record<Acceso, string> = {
  publico: 'Público',
  opcional: 'Público; el personal con sesión ve más datos',
  autenticado: 'Cualquier usuario con sesión',
  CLIENTE: 'Rol CLIENTE',
  STAFF: 'Roles ADMIN y TRABAJADORA',
  ADMIN: 'Rol ADMIN',
};

function aJsonSchema(esquema: ZodType) {
  const { $schema, ...resultado } = z.toJSONSchema(esquema, {
    io: 'input',
    // El patrón de fechas, emails y UUID es ilegible y ya lo describe `format`
    override: ({ jsonSchema }) => {
      if (jsonSchema.format) delete jsonSchema.pattern;
    },
  });
  return resultado;
}

function aParametros(ubicacion: 'path' | 'query', esquema?: ZodType) {
  if (!esquema) return [];
  const { properties = {}, required = [] } = aJsonSchema(esquema);

  return Object.entries(properties).map(([name, schema]) => ({
    name,
    in: ubicacion,
    required: required.includes(name),
    schema,
  }));
}

function aOperacion(grupo: string, operacion: Operacion) {
  const { resumen, acceso, esquema, consulta, exito = 200, errores = {} } = operacion;
  const { params, body } = (esquema?.shape ?? {}) as { params?: ZodType; body?: ZodType };
  const protegida = acceso !== 'publico' && acceso !== 'opcional';
  const descripciones: Record<number, string> = {};
  if (esquema || consulta) descripciones[400] = 'Datos inválidos o regla de negocio incumplida';
  if (protegida) descripciones[401] = 'Sin sesión, o sesión vencida o cerrada';
  if (protegida && acceso !== 'autenticado') descripciones[403] = 'El rol no tiene permiso';
  if (params) descripciones[404] = 'No existe';
  Object.assign(descripciones, errores);

  return {
    tags: [grupo],
    summary: resumen,
    description: `Acceso: ${ACCESOS[acceso]}.`,
    'x-acceso': acceso,
    security: acceso === 'publico' ? [] : [...(protegida ? [] : [{}]), { token: [] }],
    parameters: [...aParametros('path', params), ...aParametros('query', consulta)],
    ...(body && {
      requestBody: {
        required: !body.safeParse(undefined).success,
        content: { 'application/json': { schema: aJsonSchema(body) } },
      },
    }),
    responses: {
      [exito]: { description: 'Correcto' },
      ...Object.fromEntries(
        Object.entries(descripciones).map(([codigo, description]) => [
          codigo,
          {
            description,
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
        ])
      ),
    },
  };
}

function construirRutas() {
  const paths: Record<string, Record<string, ReturnType<typeof aOperacion>>> = {};

  for (const [grupo, operaciones] of Object.entries(RUTAS)) {
    for (const [clave, operacion] of Object.entries(operaciones)) {
      const [metodo, ruta] = clave.split(' ');
      paths[ruta] = { ...paths[ruta], [metodo.toLowerCase()]: aOperacion(grupo, operacion) };
    }
  }

  return paths;
}

export const documentoOpenApi = {
  openapi: '3.1.0',
  info: {
    title: 'API de citas del salón de manicure',
    version: '1.0.0',
    description:
      'Para probar las rutas protegidas, inicia sesión en `POST /api/auth/login`, copia `data.token` y pégalo en **Authorize**.\n\n' +
      'Las fechas `YYYY-MM-DD` y las horas `HH:mm` están en la zona del salón; los instantes de las respuestas, en UTC. El dinero va en pesos colombianos, sin decimales.',
  },
  servers: [{ url: '/' }],
  tags: Object.keys(RUTAS).map((name) => ({ name })),
  paths: construirRutas(),
  components: {
    securitySchemes: { token: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    schemas: {
      Error: {
        type: 'object',
        required: ['success', 'message', 'error'],
        properties: {
          success: { type: 'boolean', const: false },
          message: { type: 'string', description: 'Texto para mostrar; puede cambiar' },
          error: { type: 'string', description: 'Código estable, para usar en el código' },
          errors: {
            type: 'array',
            description: 'Detalle por campo, solo en errores de validación',
            items: {
              type: 'object',
              properties: { field: { type: 'string' }, message: { type: 'string' } },
            },
          },
        },
      },
    },
  },
};
