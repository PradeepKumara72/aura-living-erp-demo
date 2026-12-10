import { db } from '../database/connection';
import { CreateStoreIssueInput, StoreIssueSummary } from '../../domain/entities/issue.entity';

export class IssueRepository {
  getNextLotReference(po_item_id: number): string {
    const countRes = db
      .prepare('SELECT COUNT(*) as count FROM store_issue_notes WHERE po_item_id = ?')
      .get(po_item_id) as { count: number };
    return `LOT-${String(countRes.count + 1).padStart(2, '0')}`;
  }

  createStoreIssue(data: CreateStoreIssueInput): { sin_id: number; sin_number: string } {
    const transaction = db.transaction(() => {
      const requestedMap = new Map<number, number>();
      for (const item of data.items) {
        requestedMap.set(item.material_id, (requestedMap.get(item.material_id) || 0) + item.quantity);
      }

      for (const [matId, reqQty] of requestedMap.entries()) {
        const mat = db.prepare('SELECT name, current_stock FROM raw_materials WHERE id = ?').get(matId) as
          | { name: string; current_stock: number }
          | undefined;
        if (!mat) throw new Error(`Material ID ${matId} not found.`);
        if (mat.current_stock < reqQty) {
          throw new Error(`Insufficient stock for "${mat.name}". Available: ${mat.current_stock}, Requested: ${reqQty}`);
        }
      }

      const countRes = db.prepare('SELECT COUNT(*) as count FROM store_issue_notes').get() as { count: number };
      const sin_number = `SIN-${new Date().getFullYear()}-${String(countRes.count + 1).padStart(4, '0')}`;

      const sinInsert = db.prepare(`
        INSERT INTO store_issue_notes (sin_number, po_id, po_item_id, worker_name, lot_batch_ref, issue_date)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      const sinResult = sinInsert.run(
        sin_number,
        data.po_id,
        data.po_item_id,
        data.worker_name.trim(),
        data.lot_batch_ref.trim(),
        data.issue_date
      );
      const sinId = sinResult.lastInsertRowid as number;

      const itemInsert = db.prepare(`
        INSERT INTO store_issue_items (store_issue_id, material_id, unit, quantity)
        VALUES (?, ?, ?, ?)
      `);
      const stockDeduct = db.prepare(`
        UPDATE raw_materials 
        SET current_stock = current_stock - ? 
        WHERE id = ?
      `);

      for (const item of data.items) {
        const mat = db.prepare('SELECT unit FROM raw_materials WHERE id = ?').get(item.material_id) as { unit: string };
        itemInsert.run(sinId, item.material_id, mat ? mat.unit : '', item.quantity);
        stockDeduct.run(item.quantity, item.material_id);
      }

      return { sin_id: sinId, sin_number };
    });

    return transaction();
  }

  updateStoreIssue(
    sinId: number,
    data: {
      po_id: number;
      po_item_id: number;
      worker_name: string;
      lot_batch_ref: string;
      issue_date: string;
      items: Array<{ material_id: number; quantity: number }>;
    }
  ): void {
    const transaction = db.transaction(() => {
      const existingSIN = db.prepare('SELECT id FROM store_issue_notes WHERE id = ?').get(sinId) as
        | { id: number }
        | undefined;
      if (!existingSIN) {
        throw new Error('Store Issue Note not found.');
      }

      // 1. Restore previous issued quantities back to raw_materials
      const prevItems = db
        .prepare('SELECT material_id, quantity FROM store_issue_items WHERE store_issue_id = ?')
        .all(sinId) as Array<{ material_id: number; quantity: number }>;

      const restoreStockStmt = db.prepare('UPDATE raw_materials SET current_stock = current_stock + ? WHERE id = ?');
      for (const prev of prevItems) {
        restoreStockStmt.run(prev.quantity, prev.material_id);
      }

      // 2. Validate new quantities against restored stock
      const requestedMap = new Map<number, number>();
      for (const item of data.items) {
        requestedMap.set(item.material_id, (requestedMap.get(item.material_id) || 0) + item.quantity);
      }

      const checkStockStmt = db.prepare('SELECT name, current_stock FROM raw_materials WHERE id = ?');
      for (const [matId, reqQty] of requestedMap.entries()) {
        const mat = checkStockStmt.get(matId) as { name: string; current_stock: number } | undefined;
        if (!mat) throw new Error(`Material ID ${matId} not found.`);
        if (mat.current_stock < reqQty) {
          throw new Error(`Insufficient stock for "${mat.name}". Available: ${mat.current_stock}, Requested: ${reqQty}`);
        }
      }

      // 3. Update Header & Replace Items
      db.prepare(`
        UPDATE store_issue_notes
        SET po_id = ?, po_item_id = ?, worker_name = ?, lot_batch_ref = ?, issue_date = ?
        WHERE id = ?
      `).run(
        data.po_id,
        data.po_item_id,
        data.worker_name.trim(),
        data.lot_batch_ref.trim(),
        data.issue_date,
        sinId
      );

      db.prepare('DELETE FROM store_issue_items WHERE store_issue_id = ?').run(sinId);

      const itemInsert = db.prepare(`
        INSERT INTO store_issue_items (store_issue_id, material_id, unit, quantity)
        VALUES (?, ?, ?, ?)
      `);
      const stockDeduct = db.prepare('UPDATE raw_materials SET current_stock = current_stock - ? WHERE id = ?');

      for (const item of data.items) {
        const mat = db.prepare('SELECT unit FROM raw_materials WHERE id = ?').get(item.material_id) as { unit: string };
        itemInsert.run(sinId, item.material_id, mat ? mat.unit : '', item.quantity);
        stockDeduct.run(item.quantity, item.material_id);
      }
    });

    transaction();
  }

  deleteStoreIssue(sinId: number): void {
    const transaction = db.transaction(() => {
      const existingSIN = db.prepare('SELECT id FROM store_issue_notes WHERE id = ?').get(sinId) as
        | { id: number }
        | undefined;
      if (!existingSIN) {
        throw new Error('Store Issue Note not found.');
      }

      const prevItems = db
        .prepare('SELECT material_id, quantity FROM store_issue_items WHERE store_issue_id = ?')
        .all(sinId) as Array<{ material_id: number; quantity: number }>;

      const restoreStockStmt = db.prepare('UPDATE raw_materials SET current_stock = current_stock + ? WHERE id = ?');
      for (const prev of prevItems) {
        restoreStockStmt.run(prev.quantity, prev.material_id);
      }

      db.prepare('DELETE FROM store_issue_items WHERE store_issue_id = ?').run(sinId);
      db.prepare('DELETE FROM store_issue_notes WHERE id = ?').run(sinId);
    });

    transaction();
  }

  getStoreIssues(searchQuery?: string, month?: string): StoreIssueSummary[] {
    let sql = `
      SELECT 
        sin.id,
        sin.sin_number,
        sin.po_id,
        sin.po_item_id,
        po.job_no,
        po.po_no,
        c.name as customer_name,
        sm.item_code,
        sm.description as sofa_description,
        sin.worker_name,
        sin.lot_batch_ref,
        sin.issue_date
      FROM store_issue_notes sin
      JOIN purchase_orders po ON sin.po_id = po.id
      JOIN customers c ON po.customer_id = c.id
      JOIN po_items pi ON sin.po_item_id = pi.id
      JOIN sofa_models sm ON pi.sofa_model_id = sm.id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (searchQuery && searchQuery.trim() !== '') {
      sql +=
        ' AND (sin.sin_number LIKE ? OR sin.worker_name LIKE ? OR sin.lot_batch_ref LIKE ? OR po.job_no LIKE ? OR sm.item_code LIKE ?)';
      const term = `%${searchQuery.trim()}%`;
      params.push(term, term, term, term, term);
    }

    if (month && month.trim() !== '') {
      sql += ' AND strftime("%Y-%m", sin.issue_date) = ?';
      params.push(month.trim());
    }

    sql += ' ORDER BY sin.id DESC';

    const sins = db.prepare(sql).all(...params) as any[];

    const itemQuery = db.prepare(`
      SELECT 
        sii.id as item_id,
        sii.material_id,
        rm.name as material_name,
        rm.description as material_description,
        sii.unit,
        sii.quantity
      FROM store_issue_items sii
      JOIN raw_materials rm ON sii.material_id = rm.id
      WHERE sii.store_issue_id = ?
    `);

    return sins.map((sin) => ({
      ...sin,
      items: itemQuery.all(sin.id) as any[],
    }));
  }

  getStoreIssueById(id: number): any | null {
    const sin = db
      .prepare(
        `
      SELECT 
        sin.id,
        sin.sin_number,
        sin.po_id,
        sin.po_item_id,
        po.job_no,
        po.po_no,
        c.name as customer_name,
        sm.item_code,
        sm.description as sofa_description,
        sin.worker_name,
        sin.lot_batch_ref,
        sin.issue_date
      FROM store_issue_notes sin
      JOIN purchase_orders po ON sin.po_id = po.id
      JOIN customers c ON po.customer_id = c.id
      JOIN po_items pi ON sin.po_item_id = pi.id
      JOIN sofa_models sm ON pi.sofa_model_id = sm.id
      WHERE sin.id = ?
    `
      )
      .get(id) as any;

    if (!sin) return null;

    const items = db
      .prepare(
        `
      SELECT 
        sii.id as item_id,
        sii.material_id,
        rm.name as material_name,
        rm.description as material_description,
        rm.current_stock,
        sii.unit,
        sii.quantity
      FROM store_issue_items sii
      JOIN raw_materials rm ON sii.material_id = rm.id
      WHERE sii.store_issue_id = ?
    `
      )
      .all(id) as any[];

    return { ...sin, items };
  }
}