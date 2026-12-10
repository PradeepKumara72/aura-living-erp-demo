import { db } from '../database/connection';
import { RawMaterial, CreateMaterialInvoiceInput, MaterialInvoiceSummary } from '../../domain/entities/material.entity';

export class MaterialRepository {
  getActiveMaterials(): RawMaterial[] {
    return db.prepare('SELECT id, name, description, unit, current_stock, is_active FROM raw_materials WHERE is_active = 1 ORDER BY name ASC, description ASC').all() as RawMaterial[];
  }

  getAllMaterials(): RawMaterial[] {
    return db.prepare('SELECT id, name, description, unit, current_stock, is_active FROM raw_materials ORDER BY id DESC').all() as RawMaterial[];
  }

  createMaterial(name: string, description: string, unit: string): RawMaterial {
    const insert = db.prepare('INSERT INTO raw_materials (name, description, unit, current_stock, is_active) VALUES (?, ?, ?, 0.0, 1)');
    const result = insert.run(name.trim(), description.trim(), unit.trim());
    return {
      id: result.lastInsertRowid as number,
      name: name.trim(),
      description: description.trim(),
      unit: unit.trim(),
      current_stock: 0.0,
      is_active: 1
    };
  }

  deleteMaterial(id: number): { action: 'DELETED' | 'DEACTIVATED' } {
    const usageCheck = db.prepare('SELECT COUNT(*) as count FROM material_invoice_items WHERE material_id = ?').get(id) as { count: number };
    if (usageCheck.count > 0) {
      db.prepare('UPDATE raw_materials SET is_active = 0 WHERE id = ?').run(id);
      return { action: 'DEACTIVATED' };
    } else {
      db.prepare('DELETE FROM raw_materials WHERE id = ?').run(id);
      return { action: 'DELETED' };
    }
  }

  getAllSuppliers(): string[] {
    const rows = db.prepare('SELECT DISTINCT supplier_name FROM material_invoices ORDER BY supplier_name ASC').all() as { supplier_name: string }[];
    return rows.map(r => r.supplier_name);
  }

  createStockInInvoice(data: CreateMaterialInvoiceInput): { invoice_id: number } {
    const transaction = db.transaction(() => {
      let totalAmount = 0;
      data.items.forEach(item => {
        totalAmount += (item.quantity * item.unit_price);
      });

      const invInsert = db.prepare(`
        INSERT INTO material_invoices (supplier_name, invoice_no, invoice_date, total_amount)
        VALUES (?, ?, ?, ?)
      `);
      const invResult = invInsert.run(data.supplier_name.trim(), data.invoice_no.trim(), data.invoice_date, totalAmount);
      const invoiceId = invResult.lastInsertRowid as number;

      const itemInsert = db.prepare(`
        INSERT INTO material_invoice_items (material_invoice_id, material_id, unit, quantity, unit_price, total_price)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      const stockUpdate = db.prepare(`
        UPDATE raw_materials 
        SET current_stock = current_stock + ? 
        WHERE id = ?
      `);

      for (const item of data.items) {
        const mat = db.prepare('SELECT unit FROM raw_materials WHERE id = ?').get(item.material_id) as { unit: string };
        const totalPrice = item.quantity * item.unit_price;
        itemInsert.run(invoiceId, item.material_id, mat ? mat.unit : '', item.quantity, item.unit_price, totalPrice);
        stockUpdate.run(item.quantity, item.material_id);
      }

      return { invoice_id: invoiceId };
    });

    return transaction();
  }

  // Update Supplier Invoice & Automatically Recalculate Stock Balances
  updateStockInInvoice(invoiceId: number, data: CreateMaterialInvoiceInput): void {
    const transaction = db.transaction(() => {
      const existingInv = db.prepare('SELECT id FROM material_invoices WHERE id = ?').get(invoiceId) as { id: number } | undefined;
      if (!existingInv) {
        throw new Error('Supplier invoice not found.');
      }

      // 1. Revert old stock quantities
      const prevItems = db
        .prepare('SELECT material_id, quantity FROM material_invoice_items WHERE material_invoice_id = ?')
        .all(invoiceId) as Array<{ material_id: number; quantity: number }>;

      const revertStockStmt = db.prepare('UPDATE raw_materials SET current_stock = current_stock - ? WHERE id = ?');
      for (const prev of prevItems) {
        revertStockStmt.run(prev.quantity, prev.material_id);
      }

      // 2. Verify no material stock drops below 0 after applying new items
      const netDeltaMap = new Map<number, number>();
      for (const item of data.items) {
        netDeltaMap.set(item.material_id, (netDeltaMap.get(item.material_id) || 0) + item.quantity);
      }

      const checkMatStmt = db.prepare('SELECT name, current_stock FROM raw_materials WHERE id = ?');
      for (const [matId, addQty] of netDeltaMap.entries()) {
        const mat = checkMatStmt.get(matId) as { name: string; current_stock: number } | undefined;
        if (!mat) throw new Error('Selected raw material not found.');
        if (mat.current_stock + addQty < 0) {
          throw new Error(`Cannot reduce quantity for "${mat.name}": Stock has already been issued to production.`);
        }
      }

      // 3. Calculate new total & update invoice header
      let totalAmount = 0;
      for (const item of data.items) {
        totalAmount += item.quantity * item.unit_price;
      }

      db.prepare(`
        UPDATE material_invoices
        SET supplier_name = ?, invoice_no = ?, invoice_date = ?, total_amount = ?
        WHERE id = ?
      `).run(data.supplier_name.trim(), data.invoice_no.trim(), data.invoice_date, totalAmount, invoiceId);

      // 4. Replace line items & apply new stock
      db.prepare('DELETE FROM material_invoice_items WHERE material_invoice_id = ?').run(invoiceId);

      const itemInsert = db.prepare(`
        INSERT INTO material_invoice_items (material_invoice_id, material_id, unit, quantity, unit_price, total_price)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      const stockUpdate = db.prepare('UPDATE raw_materials SET current_stock = current_stock + ? WHERE id = ?');

      for (const item of data.items) {
        const mat = db.prepare('SELECT unit FROM raw_materials WHERE id = ?').get(item.material_id) as { unit: string };
        const totalPrice = item.quantity * item.unit_price;
        itemInsert.run(invoiceId, item.material_id, mat ? mat.unit : '', item.quantity, item.unit_price, totalPrice);
        stockUpdate.run(item.quantity, item.material_id);
      }
    });

    transaction();
  }

  // Delete Supplier Invoice (Protected if stock was already consumed)
  deleteStockInInvoice(invoiceId: number): void {
    const transaction = db.transaction(() => {
      const existingInv = db.prepare('SELECT id, invoice_no FROM material_invoices WHERE id = ?').get(invoiceId) as
        | { id: number; invoice_no: string }
        | undefined;
      if (!existingInv) {
        throw new Error('Supplier invoice not found.');
      }

      const prevItems = db
        .prepare('SELECT material_id, quantity FROM material_invoice_items WHERE material_invoice_id = ?')
        .all(invoiceId) as Array<{ material_id: number; quantity: number }>;

      const checkStockStmt = db.prepare('SELECT name, current_stock FROM raw_materials WHERE id = ?');
      for (const prev of prevItems) {
        const mat = checkStockStmt.get(prev.material_id) as { name: string; current_stock: number } | undefined;
        if (mat && mat.current_stock < prev.quantity) {
          throw new Error(
            `Cannot delete Invoice ${existingInv.invoice_no}: Stock for "${mat.name}" has already been issued to workers.`
          );
        }
      }

      const deductStockStmt = db.prepare('UPDATE raw_materials SET current_stock = current_stock - ? WHERE id = ?');
      for (const prev of prevItems) {
        deductStockStmt.run(prev.quantity, prev.material_id);
      }

      db.prepare('DELETE FROM material_invoice_items WHERE material_invoice_id = ?').run(invoiceId);
      db.prepare('DELETE FROM material_invoices WHERE id = ?').run(invoiceId);
    });

    transaction();
  }

  getInvoices(searchQuery?: string, month?: string): MaterialInvoiceSummary[] {
    let sql = 'SELECT id, supplier_name, invoice_no, invoice_date, total_amount, created_at FROM material_invoices WHERE 1=1';
    const params: any[] = [];

    if (searchQuery && searchQuery.trim() !== '') {
      sql += ' AND (invoice_no LIKE ? OR supplier_name LIKE ?)';
      params.push(`%${searchQuery.trim()}%`, `%${searchQuery.trim()}%`);
    }

    if (month && month.trim() !== '') {
      sql += ' AND strftime("%Y-%m", invoice_date) = ?';
      params.push(month.trim());
    }

    sql += ' ORDER BY invoice_date DESC, id DESC';

    const invoices = db.prepare(sql).all(...params) as any[];

    const itemQuery = db.prepare(`
      SELECT 
        mii.id as item_id,
        mii.material_id,
        rm.name as material_name,
        rm.description as material_description,
        mii.unit,
        mii.quantity,
        mii.unit_price,
        mii.total_price
      FROM material_invoice_items mii
      JOIN raw_materials rm ON mii.material_id = rm.id
      WHERE mii.material_invoice_id = ?
    `);

    return invoices.map(inv => ({
      ...inv,
      items: itemQuery.all(inv.id) as any[]
    }));
  }

  getInvoiceById(id: number): any | null {
    const inv = db.prepare('SELECT id, supplier_name, invoice_no, invoice_date, total_amount, created_at FROM material_invoices WHERE id = ?').get(id) as any;
    if (!inv) return null;

    const items = db.prepare(`
      SELECT 
        mii.id as item_id,
        mii.material_id,
        rm.name as material_name,
        rm.description as material_description,
        mii.unit,
        mii.quantity,
        mii.unit_price,
        mii.total_price
      FROM material_invoice_items mii
      JOIN raw_materials rm ON mii.material_id = rm.id
      WHERE mii.material_invoice_id = ?
    `).all(id) as any[];

    return { ...inv, items };
  }
}