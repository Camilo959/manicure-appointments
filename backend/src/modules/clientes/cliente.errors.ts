export class ClienteError extends Error {
  constructor(
    message: string,
    public statusCode: number = 500,
    public code?: string
  ) {
    super(message);
    this.name = 'ClienteError';
  }
}

export class ClienteEmailDuplicadoError extends ClienteError {
  constructor(email: string) {
    super(
      `Ya existe un usuario con el email ${email}`,
      409,
      'CLIENTE_EMAIL_DUPLICADO'
    );
  }
}

export class ClienteCuentaYaExisteError extends ClienteError {
  constructor(telefono: string) {
    super(
      `El cliente con teléfono ${telefono} ya tiene una cuenta asociada`,
      409,
      'CLIENTE_CUENTA_YA_EXISTE'
    );
  }
}

export class ClienteTelefonoDuplicadoError extends ClienteError {
  constructor(telefono: string) {
    super(`Ya existe un cliente con el teléfono ${telefono}`, 409, 'CLIENTE_TELEFONO_DUPLICADO');
  }
}

export class ClienteNoEncontradoError extends ClienteError {
  constructor() {
    super('Cliente no encontrado', 404, 'CLIENTE_NO_ENCONTRADO');
  }
}
