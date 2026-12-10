import { db } from '../database/connection';
import { CreateDeliveryNoteInput, DeliveryNoteSummary } from '../../domain/entities/delivery.entity';

export class DeliveryRepository {
  getJobsReadyForDispatch(): any[] {
    const jobs = db.prepare(`
      SELECT 
        po.id,
        po.job_no,
        po.po_no,
        po.ho_po_no,
        po.delivery_location,
        c.name as customer_name
      FROM purchase_orders po
      JOIN customers c ON po.customer_id = c.id
      WHERE po.status != 'CANCELLED' AND po.status != 'COMPLETED'
      ORDER BY po.id DESC
    `).all() as any[];

    const itemQuery = db.prepare(`
      SELECT 
        pi.id as po_item_id,
        sm.item_code,
        sm.description,
        pi.ordered_qty,
        pi.produced_qty,
        pi.delivered_qty,
        (pi.produced_qty - pi.delivered_qty) as available_to_deliver
      FROM po_items pi
      JOIN sofa_models sm ON pi.sofa_model_id = sm.id
      WHERE pi.po_id = ? AND (pi.produced_qty - pi.delivered_qty) > 0
    `);

    return jobs
      .map(job => ({
        ...job,
        items: itemQuery.all(job.id) as any[]
      }))
      .filter(job => job.items.length > 0);
  }

  private recalculatePOStatus(poId: number) {
    const po = db.prepare('SELECT status FROM purchase_orders WHERE id = ?').get(poId) as { status: string } | undefined;
    if (!po || po.status === 'CANCELLED') return;

    const totals = db.prepare(`
      SELECT 
        COALESCE(SUM(ordered_qty), 0) as ord,
        COALESCE(SUM(produced_qty), 0) as prod,
        COALESCE(SUM(delivered_qty), 0) as deliv
      FROM po_items
      WHERE po_id = ?
    `).get(poId) as { ord: number; prod: number; deliv: number };

    let status = 'PENDING';
    if (totals.ord > 0 && totals.deliv >= totals.ord) {
      status = 'COMPLETED';
    } else if (totals.prod > 0 || totals.deliv > 0) {
      status = 'IN_PROGRESS';
    }
    db.prepare('UPDATE purchase_orders SET status = ? WHERE id = ?').run(status, poId);
  }

  createDeliveryNote(data: CreateDeliveryNoteInput): { dn_id: number; dn_number: string } {
    const transaction = db.transaction(() => {
      const dnInsert = db.prepare(`
        INSERT INTO delivery_notes (dn_number, po_id, delivery_date, delivery_address, vehicle_no, invoice_no)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      const result = dnInsert.run(
        data.dn_number.trim(),
        data.po_id,
        data.delivery_date,
        data.delivery_address.trim(),
        data.vehicle_no ? data.vehicle_no.trim() : null,
        data.invoice_no ? data.invoice_no.trim() : null
      );
      const dnId = result.lastInsertRowid as number;

      const itemInsert = db.prepare(`
        INSERT INTO delivery_note_items (delivery_note_id, po_item_id, quantity)
        VALUES (?, ?, ?)
      `);
      const updatePoItem = db.prepare(`
        UPDATE po_items 
        SET delivered_qty = delivered_qty + ? 
        WHERE id = ?
      `);

      for (const item of data.items) {
        itemInsert.run(dnId, item.po_item_id, item.quantity);
        updatePoItem.run(item.quantity, item.po_item_id);
      }

      this.recalculatePOStatus(data.po_id);
      return { dn_id: dnId, dn_number: data.dn_number };
    });

    return transaction();
  }

  updateDeliveryNote(
    dnId: number,
    data: {
      dn_number: string;
      delivery_date: string;
      delivery_address: string;
      vehicle_no?: string;
      invoice_no?: string;
      items: Array<{ po_item_id: number; quantity: number }>;
    }
  ): void {
    const transaction = db.transaction(() => {
      const existingDN = db.prepare('SELECT id, po_id FROM delivery_notes WHERE id = ?').get(dnId) as
        | { id: number; po_id: number }
        | undefined;
      if (!existingDN) {
        throw new Error('Delivery Note not found.');
      }

      // 1. Revert previous delivered quantities
      const prevItems = db
        .prepare('SELECT po_item_id, quantity FROM delivery_note_items WHERE delivery_note_id = ?')
        .all(dnId) as Array<{ po_item_id: number; quantity: number }>;

      const revertStmt = db.prepare('UPDATE po_items SET delivered_qty = MAX(0, delivered_qty - ?) WHERE id = ?');
      for (const prev of prevItems) {
        revertStmt.run(prev.quantity, prev.po_item_id);
      }

      // 2. Validate new quantities against produced stock
      const checkItemStmt = db.prepare('SELECT produced_qty, delivered_qty FROM po_items WHERE id = ? AND po_id = ?');
      for (const item of data.items) {
        const poItem = checkItemStmt.get(item.po_item_id, existingDN.po_id) as
          | { produced_qty: number; delivered_qty: number }
          | undefined;
        if (!poItem) {
          throw new Error('Invalid sofa item for this Purchase Order.');
        }
        const available = poItem.produced_qty - poItem.delivered_qty;
        if (item.quantity > available) {
          throw new Error(`Dispatch quantity (${item.quantity}) exceeds available ready stock (${available}).`);
        }
      }

      // 3. Update Header & Replace Items
      db.prepare(`
        UPDATE delivery_notes
        SET dn_number = ?, delivery_date = ?, delivery_address = ?, vehicle_no = ?, invoice_no = ?
        WHERE id = ?
      `).run(
        data.dn_number.trim(),
        data.delivery_date,
        data.delivery_address.trim(),
        data.vehicle_no ? data.vehicle_no.trim() : null,
        data.invoice_no ? data.invoice_no.trim() : null,
        dnId
      );

      db.prepare('DELETE FROM delivery_note_items WHERE delivery_note_id = ?').run(dnId);

      const insertItemStmt = db.prepare(`
        INSERT INTO delivery_note_items (delivery_note_id, po_item_id, quantity)
        VALUES (?, ?, ?)
      `);
      const applyDeliveredStmt = db.prepare('UPDATE po_items SET delivered_qty = delivered_qty + ? WHERE id = ?');

      for (const item of data.items) {
        insertItemStmt.run(dnId, item.po_item_id, item.quantity);
        applyDeliveredStmt.run(item.quantity, item.po_item_id);
      }

      // 4. Recalculate PO Status
      this.recalculatePOStatus(existingDN.po_id);
    });

    transaction();
  }

  deleteDeliveryNote(dnId: number): void {
    const transaction = db.transaction(() => {
      const existingDN = db.prepare('SELECT id, po_id FROM delivery_notes WHERE id = ?').get(dnId) as
        | { id: number; po_id: number }
        | undefined;
      if (!existingDN) {
        throw new Error('Delivery Note not found.');
      }

      const prevItems = db
        .prepare('SELECT po_item_id, quantity FROM delivery_note_items WHERE delivery_note_id = ?')
        .all(dnId) as Array<{ po_item_id: number; quantity: number }>;

      const revertStmt = db.prepare('UPDATE po_items SET delivered_qty = MAX(0, delivered_qty - ?) WHERE id = ?');
      for (const prev of prevItems) {
        revertStmt.run(prev.quantity, prev.po_item_id);
      }

      db.prepare('DELETE FROM delivery_note_items WHERE delivery_note_id = ?').run(dnId);
      db.prepare('DELETE FROM delivery_notes WHERE id = ?').run(dnId);

      this.recalculatePOStatus(existingDN.po_id);
    });

    transaction();
  }

  getDeliveryNotes(searchQuery?: string, month?: string): DeliveryNoteSummary[] {
    let sql = `
      SELECT 
        dn.id,
        dn.dn_number,
        dn.po_id,
        po.job_no,
        po.po_no,
        po.ho_po_no,
        c.name as customer_name,
        dn.delivery_date,
        dn.delivery_address,
        COALESCE(dn.vehicle_no, 'N/A') as vehicle_no,
        COALESCE(dn.invoice_no, 'N/A') as invoice_no,
        COALESCE(SUM(dni.quantity), 0) as total_sofas
      FROM delivery_notes dn
      JOIN purchase_orders po ON dn.po_id = po.id
      JOIN customers c ON po.customer_id = c.id
      LEFT JOIN delivery_note_items dni ON dn.id = dni.delivery_note_id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (searchQuery && searchQuery.trim() !== '') {
      sql += ' AND (dn.dn_number LIKE ? OR po.job_no LIKE ? OR po.po_no LIKE ? OR c.name LIKE ? OR dn.vehicle_no LIKE ?)';
      const term = `%${searchQuery.trim()}%`;
      params.push(term, term, term, term, term);
    }

    if (month && month.trim() !== '') {
      sql += ' AND strftime("%Y-%m", dn.delivery_date) = ?';
      params.push(month.trim());
    }

    sql += ' GROUP BY dn.id ORDER BY dn.id DESC';

    const dns = db.prepare(sql).all(...params) as any[];

    const itemQuery = db.prepare(`
      SELECT 
        dni.id as item_id,
        dni.po_item_id,
        sm.item_code,
        sm.description,
        dni.quantity
      FROM delivery_note_items dni
      JOIN po_items pi ON dni.po_item_id = pi.id
      JOIN sofa_models sm ON pi.sofa_model_id = sm.id
      WHERE dni.delivery_note_id = ?
    `);

    return dns.map(dn => ({
      ...dn,
      items: itemQuery.all(dn.id) as any[]
    }));
  }

  getDeliveryNoteById(id: number): any | null {
    const dn = db.prepare(`
      SELECT 
        dn.id,
        dn.dn_number,
        dn.po_id,
        po.job_no,
        po.po_no,
        po.ho_po_no,
        c.name as customer_name,
        dn.delivery_date,
        dn.delivery_address,
        COALESCE(dn.vehicle_no, '') as vehicle_no,
        COALESCE(dn.invoice_no, '') as invoice_no
      FROM delivery_notes dn
      JOIN purchase_orders po ON dn.po_id = po.id
      JOIN customers c ON po.customer_id = c.id
      WHERE dn.id = ?
    `).get(id) as any;

    if (!dn) return null;

    // Include all PO items with available stock calculation (including current DN's qty) for Edit Modal
    const allPoItems = db.prepare(`
      SELECT 
        pi.id as po_item_id,
        sm.item_code,
        sm.description,
        pi.produced_qty,
        pi.delivered_qty,
        COALESCE(dni.quantity, 0) as current_dn_qty
      FROM po_items pi
      JOIN sofa_models sm ON pi.sofa_model_id = sm.id
      LEFT JOIN delivery_note_items dni ON dni.po_item_id = pi.id AND dni.delivery_note_id = ?
      WHERE pi.po_id = ?
    `).all(id, dn.po_id) as any[];

    const items = allPoItems
      .filter(i => i.current_dn_qty > 0)
      .map(i => ({
        po_item_id: i.po_item_id,
        item_code: i.item_code,
        description: i.description,
        quantity: i.current_dn_qty
      }));

    const editableItems = allPoItems.map(i => ({
      po_item_id: i.po_item_id,
      item_code: i.item_code,
      description: i.description,
      quantity: i.current_dn_qty,
      max_available: (i.produced_qty - i.delivered_qty) + i.current_dn_qty
    })).filter(i => i.max_available > 0);

    const total_sofas = items.reduce((sum, item) => sum + item.quantity, 0);

    return { ...dn, total_sofas, items, editableItems };
  }
}