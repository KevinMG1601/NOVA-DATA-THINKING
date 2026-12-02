import { prisma } from '../config/database.js';

const DEMO_USERS = [
  { id: 'cajero', name: 'Laura Gómez', email: 'laura@demo.local', role: 'cajero', branches: ['norte'] },
  { id: 'cajero-sur', name: 'Diego Ruiz', email: 'diego@demo.local', role: 'cajero', branches: ['sur'] },
  { id: 'admin', name: 'Camila Torres', email: 'camila@demo.local', role: 'administrador', branches: ['norte'] },
  { id: 'jefe', name: 'Luis Pérez', email: 'luis@demo.local', role: 'jefe', branches: ['norte'] },
  { id: 'tesoreria', name: 'Andrea Rojas', email: 'andrea@demo.local', role: 'tesoreria', branches: ['norte', 'centro', 'sur', 'valle-de-lili'] },
  { id: 'ingeniera', name: 'Valentina Díaz', email: 'valentina@demo.local', role: 'ingeniera', branches: ['norte', 'centro', 'sur', 'valle-de-lili'] },
  { id: 'gerencia', name: 'Kevin · Gerencia', email: 'kevin@demo.local', role: 'gerencia', branches: ['norte', 'centro', 'sur', 'valle-de-lili'] },
  { id: 'owner', name: 'Configuración', email: 'owner@demo.local', role: 'superadmin', branches: ['norte', 'centro', 'sur', 'valle-de-lili'] },
] as const;

export async function seedDemo(): Promise<void> {
  if (await prisma.user.findFirst()) return;
  for (const [id, name] of [
    ['norte', 'Alameda'],
    ['centro', 'Vipasa'],
    ['sur', 'Limonar'],
    ['valle-de-lili', 'Valle de Lili'],
  ] as const) {
    await prisma.branch.create({ data: { id, name } });
  }
  for (const user of DEMO_USERS) {
    await prisma.user.create({ data: { ...user, branches: [...user.branches], active: true } });
  }
  for (const employee of [
    { id: 'ana', name: 'Ana Martínez', branch: 'norte', job: 'Cocinera', zone: 'Cocina', document: '1030123456', siigoContract: 'CT-1001', active: true },
    { id: 'juan', name: 'Juan López', branch: 'norte', job: 'Mesero', zone: 'Servicio', document: '1030654321', siigoContract: 'CT-1002', active: true },
    { id: 'maria', name: 'María Castro', branch: 'sur', job: 'Mesera', zone: 'Servicio', document: '1122334455', siigoContract: 'CT-2001', active: true },
  ]) {
    await prisma.employee.create({ data: employee });
  }
  for (const product of [
    { id: 'plato', name: 'Plato de cerámica', unit: 'unidad', price: 1800000 },
    { id: 'pollo', name: 'Pechuga de pollo', unit: 'kg', price: 2200000 },
    { id: 'vaso', name: 'Vaso de vidrio', unit: 'unidad', price: 850000 },
  ]) {
    await prisma.product.create({
      data: {
        id: product.id,
        name: product.name,
        unit: product.unit,
        priceCents: BigInt(product.price),
        priceUnitCents: BigInt(product.price),
        priceKgCents: BigInt(product.price),
        active: true,
      },
    });
  }
}
