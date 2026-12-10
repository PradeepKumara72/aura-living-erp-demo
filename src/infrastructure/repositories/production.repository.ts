import { db } from '../database/connection';
import { ProductionEntryInput, ProductionLogSummary, ActiveJobOption } from '../../domain/entities/production.entity';

export class ProductionRepository {
  getActiveJobsForProduction(): ActiveJobOption[] {
    const jobs = db.prepare(`
      SELECT 
        po.id,
        po.job_no,
        po.po_no,
        c.name as customer_name
      FROM purchase_orders po
      JOIN customers c ON po.customer_id = c.id
      WHERE po.status != 'CANCELLED' AND po.status != 'COMPLETED'
      ORDER BY po.id DESC
    `).all() as any[];

    const itemQuery = db.prepare(`
      SELECT 
        pi.id as po_item_id,
        pi.sofa_model_id,
        sm.item_code,
        sm.description,
        pi.ordered_qty,
        pi.produced_qty,
        (pi.ordered_qty - pi.produced_qty) as balance_to_produce
      FROM po_items pi
      JOIN sofa_models sm ON pi.sofa_model_id = sm.id
      WHERE pi.po_id = ? AND (pi.ordered_qty - pi.produced_qty) > 0
    `);

    return jobs
      .map(job => ({
        ...job,
        items: itemQuery.all(job.id) as any[]
      }))
      .filter(job => job.items.length > 0);
  }

  recordProduction(data: ProductionEntryInput): { entry_id: number; updated_balance: number } {
    const transaction = db.transaction(() => {
      const insert = db.prepare(`
        INSERT INTO production_entries (po_id, po_item_id, barcode_serial, quantity_produced, notes)
        VALUES (?, ?, ?, ?, ?)
      `);
      const result = insert.run(
        data.po_id,
        data.po_item_id,
        data.barcode_serial ? data.barcode_serial.trim() : null,
        data.quantity_produced,
        data.notes ? data.notes.trim() : null
      );
      const entryId = result.lastInsertRowid as number;

      db.prepare(`
        UPDATE po_items 
        SET produced_qty = produced_qty + ? 
        WHERE id = ?
      `).run(data.quantity_produced, data.po_item_id);

      db.prepare(`
        UPDATE purchase_orders 
        SET status = 'IN_PRODUCTION' 
        WHERE id = ? AND status = 'PENDING'
      `).run(data.po_id);

      const item = db.prepare(`
        SELECT (ordered_qty - produced_qty) as balance 
        FROM po_items 
        WHERE id = ?
      `).get(data.po_item_id) as { balance: number };

      return { entry_id: entryId, updated_balance: item.balance };
    });

    return transaction();
  }

  getProductionLogs(searchQuery?: string, limit: number = 50): ProductionLogSummary[] {
    let sql = `
      SELECT 
        pe.id,
        pe.po_item_id,
        po.job_no,
        po.po_no,
        c.name as customer_name,
        sm.item_code,
        sm.description,
        COALESCE(pe.barcode_serial, 'N/A') as barcode_serial,
        pe.quantity_produced,
        pe.entry_date,
        COALESCE(pe.notes, '') as notes
      FROM production_entries pe
      JOIN purchase_orders po ON pe.po_id = po.id
      JOIN po_items pi ON pe.po_item_id = pi.id
      JOIN sofa_models sm ON pi.sofa_model_id = sm.id
      JOIN customers c ON po.customer_id = c.id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (searchQuery && searchQuery.trim() !== '') {
      sql += ' AND (pe.barcode_serial LIKE ? OR po.job_no LIKE ? OR po.po_no LIKE ? OR sm.item_code LIKE ?)';
      const term = `%${searchQuery.trim()}%`;
      params.push(term, term, term, term);
    }

    sql += ' ORDER BY pe.id DESC LIMIT ?';
    params.push(limit);

    return db.prepare(sql).all(...params) as ProductionLogSummary[];
  }

  // Get Single Production Log by ID
  getProductionLogById(id: number): any | null {
    return db.prepare('SELECT id, po_id, po_item_id, barcode_serial, quantity_produced, notes FROM production_entries WHERE id = ?').get(id);
  }

  // Update Production Log (ACID Transaction with Qty Difference Adjustment)
  updateProductionLog(id: number, newQty: number, barcode: string, notes: string): void {
    const transaction = db.transaction(() => {
      const oldEntry = db.prepare('SELECT po_item_id, quantity_produced FROM production_entries WHERE id = ?').get(id) as { po_item_id: number; quantity_produced: number };
      if (!oldEntry) throw new Error('Production log not found.');

      const qtyDiff = newQty - oldEntry.quantity_produced;

      // Update entry
      db.prepare(`
        UPDATE production_entries 
        SET quantity_produced = ?, barcode_serial = ?, notes = ? 
        WHERE id = ?
      `).run(newQty, barcode ? barcode.trim() : null, notes ? notes.trim() : null, id);

      // Adjust po_items produced_qty
      db.prepare(`
        UPDATE po_items 
        SET produced_qty = produced_qty + ? 
        WHERE id = ?
      `).run(qtyDiff, oldEntry.po_item_id);
    });

    transaction();
  }

  // Delete Production Log (ACID Transaction with Stock Deduction)
  deleteProductionLog(id: number): void {
    const transaction = db.transaction(() => {
      const entry = db.prepare('SELECT po_item_id, quantity_produced FROM production_entries WHERE id = ?').get(id) as { po_item_id: number; quantity_produced: number };
      if (!entry) throw new Error('Production log not found.');

      // Reduce produced_qty from po_items
      db.prepare(`
        UPDATE po_items 
        SET produced_qty = MAX(0, produced_qty - ?) 
        WHERE id = ?
      `).run(entry.quantity_produced, entry.po_item_id);

      // Delete log entry
      db.prepare('DELETE FROM production_entries WHERE id = ?').run(id);
    });

    transaction();
  }
}