/**
 * Estructura común de los emails: encabezado, contenido y pie.
 * `contenido` es HTML: los datos del usuario deben llegar ya escapados.
 */
export function generarEmailBase(titulo: string, contenido: string): string {
  return `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${titulo}</title>
</head>
<body style="margin: 0; padding: 40px 0; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f4f4f4; color: #333333;">
  <table role="presentation" align="center" style="width: 600px; max-width: 100%; border-collapse: collapse; background-color: #ffffff; border-radius: 8px;">
    <tr>
      <td style="padding: 32px 40px; background-color: #11998e; border-radius: 8px 8px 0 0; text-align: center;">
        <h1 style="margin: 0; color: #ffffff; font-size: 28px;">${titulo}</h1>
      </td>
    </tr>
    <tr>
      <td style="padding: 30px 40px; font-size: 16px; line-height: 1.6;">
        ${contenido}
      </td>
    </tr>
    <tr>
      <td style="padding: 20px 40px; background-color: #f8f9fa; border-radius: 0 0 8px 8px; color: #999999; font-size: 12px; text-align: center;">
        Este es un correo automático, por favor no respondas a este mensaje.
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}
