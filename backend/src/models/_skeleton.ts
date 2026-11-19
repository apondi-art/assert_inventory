/**
 * MODULE SKELETON — copy this file when creating a new module
 * ─────────────────────────────────────────────────────────────────────────────
 * Replace every occurrence of "Thing" / "thing" / "things" with your module name.
 * Delete this comment block when done.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import db from '../config/db.config.js';
import { newId, nowUtc } from '../utils/conventions.js';

// ─── Types ───────────────────────────────────────────────────────────────────

export interface Thing {
  id: string;               // UUID — never an integer
  name: string;
  amount: number;           // Money stored as integer KES (no decimals)
  department_id: string;    // FK — always UUID
  created_by: string;       // FK to users.id
  row_version: number;      // Incremented on every update (conflict detection)
  created_at: Date;         // UTC timestamp
  updated_at: Date;         // UTC timestamp
}

export interface CreateThingInput {
  name: string;
  amount: number;
  department_id: string;
  created_by: string;
}

export interface UpdateThingInput {
  name?: string;
  amount?: number;
  row_version: number;      // Required — client must send the version it last read
}

// ─── Model ───────────────────────────────────────────────────────────────────

export const ThingModel = {

  async findById(id: string): Promise<Thing | undefined> {
    return db('things').where({ id }).first();
  },

  async findAll(): Promise<Thing[]> {
    return db('things').orderBy('created_at', 'desc');
  },

  async create(input: CreateThingInput): Promise<Thing> {
    const [row] = await db('things')
      .insert({
        id:            newId(),       // ← always use newId(), never db auto-increment
        name:          input.name,
        amount:        input.amount,
        department_id: input.department_id,
        created_by:    input.created_by,
        row_version:   1,             // ← start at 1
        created_at:    nowUtc(),
        updated_at:    nowUtc(),
      })
      .returning('*');
    return row;
  },

  async update(id: string, input: UpdateThingInput): Promise<Thing> {
    const [row] = await db('things')
      .where({ id })
      .update({
        ...input,
        row_version: db.raw('row_version + 1'),  // ← always increment
        updated_at:  nowUtc(),
      })
      .returning('*');
    return row;
  },

  async delete(id: string): Promise<void> {
    await db('things').where({ id }).delete();
  },
};
