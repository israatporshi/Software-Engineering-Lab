import { departments } from "../src/analysis/departments.js";
import { ROLES } from "../src/constants/roles.js";

export async function seedCatalog(prisma) {
  for (const roleName of Object.values(ROLES)) {
    await prisma.role.upsert({ where: { roleName }, create: { roleName }, update: {} });
  }
  for (const { name, scope, category } of departments) {
    const department = await prisma.department.upsert({
      where: { departmentName: name },
      create: { departmentName: name, description: scope },
      update: {},
    });
    await prisma.category.upsert({
      where: { categoryName: category },
      create: { categoryName: category, departmentId: department.departmentId },
      update: {},
    });
  }
  await prisma.category.upsert({
    where: { categoryName: "OTHER" },
    create: { categoryName: "OTHER" },
    update: {},
  });
}
