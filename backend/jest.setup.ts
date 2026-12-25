import prisma from './src/config/prisma';
import { resetDatabase } from './src/__tests__/setup/test-helpers';

beforeEach(resetDatabase);

afterAll(async () => {
  await prisma.$disconnect();
});
