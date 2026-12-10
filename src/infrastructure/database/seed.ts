import { db } from './connection';

export function seedInitialData() {
  // 1. Roles Seed
  const checkRole = db.prepare('SELECT COUNT(*) as count FROM roles').get() as { count: number };
  if (checkRole.count === 0) {
    db.prepare("INSERT INTO roles (role_name) VALUES ('ADMIN'), ('MANAGER'), ('CASHIER')").run();
  }

  // 2. Demo B2B Customers Seed (Privacy-Safe Sample Data)
  const checkCustomer = db.prepare('SELECT COUNT(*) as count FROM customers').get() as { count: number };
  if (checkCustomer.count === 0) {
    const insertCustomer = db.prepare('INSERT INTO customers (name, address, phone) VALUES (?, ?, ?)');
    insertCustomer.run('Nordic Living Interiors Ltd.', '450 Design District, Suite 200', '+1 (555) 234-5678');
    insertCustomer.run('Apex Hospitality Group', '88 Harbor Boulevard, Commercial Bay', '+1 (555) 876-5432');
    insertCustomer.run('Metro Home Furnishings', '120 Industrial Parkway, West Wing', '+1 (555) 345-6789');
  }

  // 3. Demo Sofa Models Catalog Seed (Preserved on Reset)
  const checkSofas = db.prepare('SELECT COUNT(*) as count FROM sofa_models').get() as { count: number };
  if (checkSofas.count === 0) {
    const insertSofa = db.prepare('INSERT INTO sofa_models (item_code, description, is_active) VALUES (?, ?, 1)');
    insertSofa.run('MOD-SYD-L-BG', 'SYDNEY L-SHAPE CORNER SOFA - WARM BEIGE');
    insertSofa.run('MOD-SYD-L-NV', 'SYDNEY L-SHAPE CORNER SOFA - ROYAL NAVY');
    insertSofa.run('MOD-RIO-321-CH', 'RIO 3+2+1 LUXURY SUITE - CHARCOAL GREY');
    insertSofa.run('MOD-OSL-2S-EM', 'OSLO 2-SEATER LOUNGE SOFA - EMERALD VELVET');
  }

  // 4. Demo Raw Materials Catalog Seed (Preserved on Reset)
  const checkMaterials = db.prepare('SELECT COUNT(*) as count FROM raw_materials').get() as { count: number };
  if (checkMaterials.count === 0) {
    const insertMat = db.prepare(
      'INSERT INTO raw_materials (name, description, unit, current_stock, is_active) VALUES (?, ?, ?, ?, 1)'
    );
    insertMat.run('Kiln-Dried Teak Timber', 'Seasoned structural frame hardwood (2x2 inch)', 'Meters', 0.0);
    insertMat.run('High-Density Foam (32D)', 'Premium seat cushion orthopedic foam sheets', 'Sheets', 0.0);
    insertMat.run('Woven Linen Upholstery', 'Stain-resistant commercial grade fabric - Beige', 'Meters', 0.0);
    insertMat.run('Velvet Upholstery Fabric', 'Soft-touch luxury upholstery - Royal Navy', 'Meters', 0.0);
    insertMat.run('Pocket Spring Coils', 'Heavy-duty tempered steel seat suspension springs', 'Units', 0.0);
  }
}