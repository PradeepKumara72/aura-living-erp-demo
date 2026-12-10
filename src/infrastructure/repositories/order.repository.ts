import { db } from '../database/connection';
import { CreatePOInput, SofaModel, Customer } from '../../domain/entities/order.entity';

export class OrderRepository {
  getActiveSofaModels(): SofaModel[] {
    return db.prepare('SELECT id, item_code, description, is_active FROM sofa_models WHERE is_active = 1 ORDER BY item_code ASC').all() as SofaModel[];
  }

  getAllSofaModels(): SofaModel[] {
    return db.prepare('SELECT id, item_code, description, is_active FROM sofa_models ORDER BY id DESC').all() as SofaModel[];
  }

  createSofaModel(item_code: string, description: string): SofaModel {
    const insert = db.prepare('INSERT INTO sofa_models (item_code, description, is_active) VALUES (?, ?, 1)');
    const result = insert.run(item_code.trim().toUpperCase(), description.trim());
    return {
      id: result.lastInsertRowid as number,
      item_code: item_code.trim().toUpperCase(),
      description: description.trim(),
      is_active: 1
    };
  }

  deleteSofaModel(id: number): { action: 'DELETED' | 'DEACTIVATED' } {
    const usageCheck = db.prepare('SELECT COUNT(*) as count FROM po_items WHERE sofa_model_id = ?').get(id) as { count: number };
    if (usageCheck.count > 0) {
      db.prepare('UPDATE sofa_models SET is_active = 0 WHERE id = ?').run(id);
      return { action: 'DEACTIVATED' };
    } else {
      db.prepare('DELETE FROM sofa_models WHERE id = ?').run(id);
      return { action: 'DELETED' };
    }
  }

  getAllCustomers(): Customer[] {
    return db.prepare('SELECT id, name, address, phone FROM customers ORDER BY name ASC').all() as Customer[];
  }

  createCustomer(name: string, address?: string, phone?: string): Customer {
    const insert = db.prepare('INSERT INTO customers (name, address, phone) VALUES (?, ?, ?)');
    const result = insert.run(name.trim(), address?.trim() || null, phone?.trim() || null);
    return {
      id: result.lastInsertRowid as number,
      name: name.trim(),
      address: address?.trim(),
      phone: phone?.trim()
    };
  }

  private assertUniquePONumbers(poNo: string, hoPoNo?: string, excludePoId?: number): void {
    const cleanPo = poNo.trim();
    const existingPo = excludePoId
      ? (db.prepare('SELECT job_no FROM purchase_orders WHERE LOWER(po_no) = LOWER(?) AND id != ?').get(cleanPo, excludePoId) as { job_no: string } | undefined)
      : (db.prepare('SELECT job_no FROM purchase_orders WHERE LOWER(po_no) = LOWER(?)').get(cleanPo) as { job_no: string } | undefined);

    if (existingPo) {
      throw new Error(`Duplicate Customer PO Number "${cleanPo}"! Already used in ${existingPo.job_no}.`);
    }

    if (hoPoNo && hoPoNo.trim() !== '') {
      const cleanHo = hoPoNo.trim();
      const existingHo = excludePoId
        ? (db.prepare('SELECT job_no FROM purchase_orders WHERE LOWER(ho_po_no) = LOWER(?) AND id != ?').get(cleanHo, excludePoId) as { job_no: string } | undefined)
        : (db.prepare('SELECT job_no FROM purchase_orders WHERE LOWER(ho_po_no) = LOWER(?)').get(cleanHo) as { job_no: string } | undefined);

      if (existingHo) {
        throw new Error(`Duplicate HO PO Number "${cleanHo}"! Already used in ${existingHo.job_no}.`);
      }
    }
  }

  createPurchaseOrder(data: CreatePOInput): { job_id: number; job_no: string } {
    const insertTransaction = db.transaction(() => {
      this.assertUniquePONumbers(data.po_no, data.ho_po_no);

      const countResult = db.prepare('SELECT COUNT(*) as count FROM purchase_orders').get() as { count: number };
      const nextId = countResult.count + 1;
      const job_no = `JOB-${new Date().getFullYear()}-${String(nextId).padStart(4, '0')}`;

      const poInsert = db.prepare(`
        INSERT INTO purchase_orders (job_no, po_no, ho_po_no, customer_id, order_date, delivery_date, delivery_location, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING')
      `);

      const result = poInsert.run(
        job_no,
        data.po_no.trim(),
        data.ho_po_no ? data.ho_po_no.trim() : null,
        data.customer_id,
        data.order_date,
        data.delivery_date || null,
        data.delivery_location ? data.delivery_location.trim() : null
      );

      const poId = result.lastInsertRowid as number;

      const itemInsert = db.prepare(`
        INSERT INTO po_items (po_id, sofa_model_id, ordered_qty, unit_price, total_value, produced_qty, delivered_qty)
        VALUES (?, ?, ?, ?, ?, 0, 0)
      `);

      for (const item of data.items) {
        const total_value = item.ordered_qty * item.unit_price;
        itemInsert.run(poId, item.sofa_model_id, item.ordered_qty, item.unit_price, total_value);
      }

      return { job_id: poId, job_no };
    });

    return insertTransaction();
  }

  updatePurchaseOrder(
    poId: number,
    data: {
      po_no: string;
      ho_po_no?: string;
      customer_id: number;
      order_date: string;
      delivery_date?: string;
      delivery_location?: string;
      items: Array<{
        item_id?: number;
        sofa_model_id: number;
        ordered_qty: number;
        unit_price: number;
      }>;
    }
  ): void {
    const updateTransaction = db.transaction(() => {
      const existingPO = db.prepare('SELECT id, status FROM purchase_orders WHERE id = ?').get(poId) as
        | { id: number; status: string }
        | undefined;
      if (!existingPO) {
        throw new Error('Purchase Order not found.');
      }

      this.assertUniquePONumbers(data.po_no, data.ho_po_no, poId);

      db.prepare(`
        UPDATE purchase_orders
        SET po_no = ?, ho_po_no = ?, customer_id = ?, order_date = ?, delivery_date = ?, delivery_location = ?
        WHERE id = ?
      `).run(
        data.po_no.trim(),
        data.ho_po_no ? data.ho_po_no.trim() : null,
        data.customer_id,
        data.order_date,
        data.delivery_date || null,
        data.delivery_location ? data.delivery_location.trim() : null,
        poId
      );

      const existingItems = db
        .prepare('SELECT id, sofa_model_id, ordered_qty, produced_qty, delivered_qty FROM po_items WHERE po_id = ?')
        .all(poId) as Array<{
        id: number;
        sofa_model_id: number;
        ordered_qty: number;
        produced_qty: number;
        delivered_qty: number;
      }>;

      const existingMap = new Map(existingItems.map((i) => [i.id, i]));
      const incomingIds = new Set<number>();

      const updateItemStmt = db.prepare(`
        UPDATE po_items
        SET sofa_model_id = ?, ordered_qty = ?, unit_price = ?, total_value = ?
        WHERE id = ? AND po_id = ?
      `);

      const insertItemStmt = db.prepare(`
        INSERT INTO po_items (po_id, sofa_model_id, ordered_qty, unit_price, total_value, produced_qty, delivered_qty)
        VALUES (?, ?, ?, ?, ?, 0, 0)
      `);

      for (const item of data.items) {
        const totalValue = item.ordered_qty * item.unit_price;

        if (item.item_id && existingMap.has(item.item_id)) {
          const prev = existingMap.get(item.item_id)!;
          incomingIds.add(item.item_id);

          const minAllowedQty = Math.max(prev.produced_qty, prev.delivered_qty);
          if (item.ordered_qty < minAllowedQty) {
            throw new Error(
              `Cannot reduce quantity below already produced (${prev.produced_qty}) or delivered (${prev.delivered_qty}) units.`
            );
          }

          if ((prev.produced_qty > 0 || prev.delivered_qty > 0) && prev.sofa_model_id !== item.sofa_model_id) {
            throw new Error('Cannot change sofa model for an item that already has production or delivery records.');
          }

          updateItemStmt.run(item.sofa_model_id, item.ordered_qty, item.unit_price, totalValue, item.item_id, poId);
        } else {
          insertItemStmt.run(poId, item.sofa_model_id, item.ordered_qty, item.unit_price, totalValue);
        }
      }

      const deleteItemStmt = db.prepare('DELETE FROM po_items WHERE id = ? AND po_id = ?');
      for (const prev of existingItems) {
        if (!incomingIds.has(prev.id)) {
          if (prev.produced_qty > 0 || prev.delivered_qty > 0) {
            throw new Error('Cannot remove a sofa item that already has production or delivery records.');
          }
          deleteItemStmt.run(prev.id, poId);
        }
      }

      if (existingPO.status !== 'CANCELLED') {
        const updatedTotals = db
          .prepare(
            'SELECT COALESCE(SUM(ordered_qty), 0) as ord, COALESCE(SUM(produced_qty), 0) as prod, COALESCE(SUM(delivered_qty), 0) as deliv FROM po_items WHERE po_id = ?'
          )
          .get(poId) as { ord: number; prod: number; deliv: number };

        let newStatus = 'PENDING';
        if (updatedTotals.ord > 0 && updatedTotals.deliv >= updatedTotals.ord) {
          newStatus = 'COMPLETED';
        } else if (updatedTotals.prod > 0 || updatedTotals.deliv > 0) {
          newStatus = 'IN_PROGRESS';
        }
        db.prepare('UPDATE purchase_orders SET status = ? WHERE id = ?').run(newStatus, poId);
      }
    });

    updateTransaction();
  }

  deletePurchaseOrder(poId: number): void {
    const deleteTx = db.transaction(() => {
      const po = db.prepare('SELECT id, job_no FROM purchase_orders WHERE id = ?').get(poId) as
        | { id: number; job_no: string }
        | undefined;
      if (!po) {
        throw new Error('Purchase Order not found.');
      }

      const sinCount = (db.prepare('SELECT COUNT(*) as count FROM store_issue_notes WHERE po_id = ?').get(poId) as { count: number }).count;
      if (sinCount > 0) {
        throw new Error(`Cannot delete ${po.job_no}: It has ${sinCount} Material Issue Note(s) linked. Use "Cancel Job" instead.`);
      }

      const prodCount = (db.prepare('SELECT COUNT(*) as count FROM production_entries WHERE po_id = ?').get(poId) as { count: number }).count;
      if (prodCount > 0) {
        throw new Error(`Cannot delete ${po.job_no}: It has ${prodCount} Production Log(s) recorded. Delete the production logs first or cancel the job.`);
      }

      const dnCount = (db.prepare('SELECT COUNT(*) as count FROM delivery_notes WHERE po_id = ?').get(poId) as { count: number }).count;
      if (dnCount > 0) {
        throw new Error(`Cannot delete ${po.job_no}: It has ${dnCount} Delivery Note(s) issued. Use "Cancel Job" instead.`);
      }

      db.prepare('DELETE FROM po_items WHERE po_id = ?').run(poId);
      db.prepare('DELETE FROM purchase_orders WHERE id = ?').run(poId);
    });

    deleteTx();
  }

  cancelJob(jobId: number): void {
    db.prepare("UPDATE purchase_orders SET status = 'CANCELLED' WHERE id = ?").run(jobId);
  }

  clearAllTransactionsPreserveCatalogs(): void {
    const clearTx = db.transaction(() => {
      db.prepare('DELETE FROM delivery_note_items').run();
      db.prepare('DELETE FROM delivery_notes').run();
      db.prepare('DELETE FROM invoices').run();
      db.prepare('DELETE FROM production_entries').run();
      db.prepare('DELETE FROM store_issue_items').run();
      db.prepare('DELETE FROM store_issue_notes').run();
      db.prepare('DELETE FROM po_items').run();
      db.prepare('DELETE FROM purchase_orders').run();
      db.prepare('DELETE FROM material_invoice_items').run();
      db.prepare('DELETE FROM material_invoices').run();
      db.prepare('DELETE FROM petty_cash').run();

      db.prepare('UPDATE raw_materials SET current_stock = 0.0').run();

      db.prepare(`
        DELETE FROM sqlite_sequence 
        WHERE name IN (
          'delivery_note_items', 'delivery_notes', 'invoices', 
          'production_entries', 'store_issue_items', 'store_issue_notes', 
          'po_items', 'purchase_orders', 'material_invoice_items', 
          'material_invoices', 'petty_cash'
        )
      `).run();
    });

    clearTx();
  }

  getFilteredPurchaseOrders(searchQuery?: string, month?: string): any[] {
    let sql = `
      SELECT 
        po.id,
        po.job_no,
        po.po_no,
        po.ho_po_no,
        po.customer_id,
        po.order_date,
        po.delivery_date,
        po.delivery_location,
        po.status,
        c.name as customer_name,
        c.address as customer_address,
        c.phone as customer_phone,
        COALESCE(SUM(pi.total_value), 0) as total_order_value,
        COALESCE(SUM(pi.ordered_qty), 0) as total_sofas_count
      FROM purchase_orders po
      JOIN customers c ON po.customer_id = c.id
      LEFT JOIN po_items pi ON po.id = pi.po_id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (searchQuery && searchQuery.trim() !== '') {
      sql += ' AND (po.po_no LIKE ? OR po.ho_po_no LIKE ? OR po.job_no LIKE ? OR c.name LIKE ?)';
      const term = `%${searchQuery.trim()}%`;
      params.push(term, term, term, term);
    }

    if (month && month.trim() !== '') {
      sql += ' AND strftime("%Y-%m", po.order_date) = ?';
      params.push(month.trim());
    }

    sql += ' GROUP BY po.id ORDER BY po.id DESC';

    const orders = db.prepare(sql).all(...params) as any[];

    const itemQuery = db.prepare(`
      SELECT 
        pi.id as item_id,
        pi.sofa_model_id,
        sm.item_code,
        sm.description,
        pi.ordered_qty,
        pi.unit_price,
        pi.total_value,
        pi.produced_qty,
        pi.delivered_qty
      FROM po_items pi
      JOIN sofa_models sm ON pi.sofa_model_id = sm.id
      WHERE pi.po_id = ?
    `);

    return orders.map(ord => ({
      ...ord,
      items: itemQuery.all(ord.id) as any[]
    }));
  }

  getPurchaseOrderById(id: number): any | null {
    const po = db.prepare(`
      SELECT 
        po.id,
        po.job_no,
        po.po_no,
        po.ho_po_no,
        po.customer_id,
        po.order_date,
        po.delivery_date,
        po.delivery_location,
        po.status,
        c.name as customer_name,
        c.address as customer_address,
        c.phone as customer_phone
      FROM purchase_orders po
      JOIN customers c ON po.customer_id = c.id
      WHERE po.id = ?
    `).get(id) as any;

    if (!po) return null;

    const items = db.prepare(`
      SELECT 
        pi.id as item_id,
        pi.sofa_model_id,
        sm.item_code,
        sm.description,
        pi.ordered_qty,
        pi.unit_price,
        pi.total_value,
        pi.produced_qty,
        pi.delivered_qty
      FROM po_items pi
      JOIN sofa_models sm ON pi.sofa_model_id = sm.id
      WHERE pi.po_id = ?
    `).all(id) as any[];

    const total_order_value = items.reduce((sum, item) => sum + item.total_value, 0);

    return { ...po, total_order_value, items };
  }

  getAllJobsWithProgress(filterStatus?: string): any[] {
    let sql = `
      SELECT 
        po.id as job_id,
        po.job_no,
        po.po_no,
        po.ho_po_no,
        c.name as customer_name,
        po.order_date,
        po.delivery_date,
        po.status
      FROM purchase_orders po
      JOIN customers c ON po.customer_id = c.id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (filterStatus && filterStatus !== 'ALL') {
      sql += ' AND po.status = ?';
      params.push(filterStatus);
    }

    sql += ' ORDER BY po.id DESC';

    const jobs = db.prepare(sql).all(...params) as any[];
    const today = new Date().toISOString().split('T')[0];

    const itemQuery = db.prepare(`
      SELECT 
        pi.id as item_id,
        sm.item_code,
        sm.description,
        pi.ordered_qty,
        pi.produced_qty,
        pi.delivered_qty,
        (pi.ordered_qty - pi.produced_qty) as balance_to_produce,
        (pi.produced_qty - pi.delivered_qty) as balance_to_deliver,
        pi.unit_price,
        pi.total_value
      FROM po_items pi
      JOIN sofa_models sm ON pi.sofa_model_id = sm.id
      WHERE pi.po_id = ?
    `);

    return jobs.map((job) => {
      const items = itemQuery.all(job.job_id) as any[];
      const isOverdue = job.status !== 'COMPLETED' && job.status !== 'CANCELLED' && job.delivery_date && job.delivery_date < today;

      return {
        ...job,
        is_overdue: isOverdue,
        items
      };
    });
  }
}