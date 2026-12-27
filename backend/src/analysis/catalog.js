import prisma from "../config/prisma.js";
import { analyzeComplaint } from "./routing.js";

export async function analyzeWithCatalog(description) {
  const catalog = await prisma.category.findMany({
    where: { isActive: true },
    select: {
      categoryId: true,
      categoryName: true,
      department: { select: { departmentId: true, departmentName: true, isActive: true } },
    },
  });
  return analyzeComplaint(description, catalog);
}
