-- Deja los celulares como +573001234567 y une los clientes que tenían el mismo
-- número escrito de otra forma. Se conserva el que tiene cuenta o, si ninguno
-- tiene, el más antiguo; recibe las citas de los demás y, si no tenía, su email.
-- Los teléfonos que no son celulares colombianos no se tocan.
DO $$
BEGIN
  CREATE TEMP TABLE "_telefonos" ON COMMIT DROP AS
  SELECT
    "id",
    "userId",
    "email",
    '+57' || right(digitos, 10) AS telefono,
    first_value("id") OVER (
      PARTITION BY right(digitos, 10)
      ORDER BY ("userId" IS NULL), "createdAt", "id"
    ) AS destino
  FROM (
    SELECT *, regexp_replace("telefono", '[^0-9]', '', 'g') AS digitos FROM "Cliente"
  ) c
  WHERE digitos ~ '^(57)?3[0-9]{9}$';

  -- Unir dos cuentas dejaría a una persona sin acceso: debe decidirse a mano.
  IF EXISTS (SELECT 1 FROM "_telefonos" GROUP BY telefono HAVING count("userId") > 1) THEN
    RAISE EXCEPTION 'Hay clientes con el mismo teléfono y cuentas distintas';
  END IF;

  UPDATE "Cita" SET "clienteId" = t.destino
  FROM "_telefonos" t
  WHERE "Cita"."clienteId" = t."id" AND t."id" <> t.destino;

  UPDATE "Cliente" SET "email" = d.email
  FROM (SELECT destino, min("email") AS email FROM "_telefonos" GROUP BY destino) d
  WHERE "Cliente"."id" = d.destino AND "Cliente"."email" IS NULL;

  DELETE FROM "Cliente" USING "_telefonos" t
  WHERE "Cliente"."id" = t."id" AND t."id" <> t.destino;

  UPDATE "Cliente" SET "telefono" = t.telefono
  FROM "_telefonos" t
  WHERE "Cliente"."id" = t."id" AND "Cliente"."telefono" <> t.telefono;
END $$;
