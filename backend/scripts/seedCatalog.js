import prisma from "../src/config/prisma.js";
import { seedCatalog } from "./seed.js";

try {
  await seedCatalog(prisma);
  console.log("Roles, departments and complaint categories are ready.");
} finally {
  await prisma.$disconnect();
}
