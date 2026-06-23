// ─── SYNC DESDE GOOGLE SHEETS → SUPABASE ─────────────────────────────────────
// Estrategia:
//   - Coincidencia por nombre (normalizado: sin acentos, minúsculas)
//   - Match encontrado → actualiza startDate, renewalDate, membershipType, membershipStatus
//   - Sin match → crea usuario nuevo con QR propio (emergencyContact pendiente)
// Ejecutar: node scripts/sync-from-sheets.mjs

import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';

const supabase = createClient(
  'https://leouxhiftwsxnokupssq.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imxlb3V4aGlmdHdzeG5va3Vwc3NxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzgxMDUwMTksImV4cCI6MjA5MzY4MTAxOX0.BaanFTrxBhpwkViY8Xi9Yp7Ci4gZJomeTUWaQjgJik4'
);

// ─── Datos del spreadsheet ────────────────────────────────────────────────────
const SHEET_DATA = [
  { name: 'Javier Silva García',          plan: 'M ilimitado',        start: '6-abr-2026',   end: '6-may-2026',   status: 'VENCIDO' },
  { name: 'Cesar Domínguez',              plan: 'M ilimitado',        start: '18-jun-2026',  end: '18-jul-2026',  status: 'AL CORRIENTE' },
  { name: 'Gabriela Benítez Morales',     plan: 'M 8 clases',         start: '19-may-2026',  end: '18-jun-2026',  status: 'POR VENCER' },
  { name: 'Xóchitl Jiménez',             plan: 'M 12 clases',        start: '18-jun-2026',  end: '18-jul-2026',  status: 'AL CORRIENTE' },
  { name: 'Marcela Flores Apolinar',      plan: 'M 16 clases',        start: '16-jun-2026',  end: '16-jul-2026',  status: 'AL CORRIENTE' },
  { name: 'Alfredo Escalante Ramírez',    plan: 'M anual',            start: '14-nov-2025',  end: '14-nov-2026',  status: 'AL CORRIENTE' },
  { name: 'Nelly Moreno',                 plan: 'M ilimitado',        start: '11-jun-2026',  end: '11-jul-2026',  status: 'AL CORRIENTE' },
  { name: 'Abdiel Gomez Morales',         plan: 'M 8 clases',         start: '17-jun-2026',  end: '17-jul-2026',  status: 'AL CORRIENTE' },
  { name: 'Yadira Pérez Mauricio',        plan: 'M ilimitado',        start: '25-may-2026',  end: '24-jun-2026',  status: 'AL CORRIENTE' },
  { name: 'German Campos Arana',          plan: 'M 1/2 anual',        start: '6-ene-2026',   end: '8-jul-2026',   status: 'AL CORRIENTE' },
  { name: 'Ronei Gross',                  plan: 'M ilimitado',        start: '18-may-2026',  end: '17-jun-2026',  status: 'VENCIDO' },
  { name: 'Marle Tiscareño Martínez',     plan: 'M ilimitado',        start: '18-jun-2026',  end: '18-jul-2026',  status: 'AL CORRIENTE' },
  { name: 'Patricio Espartaco',           plan: 'M ilimitado',        start: '7-jun-2026',   end: '7-jul-2026',   status: 'AL CORRIENTE' },
  { name: 'Tamara Lopez Villegas',        plan: 'M anual',            start: '15-jun-2025',  end: '15-jun-2026',  status: 'VENCIDO' },
  { name: 'Haydee Herrera',               plan: 'M ilimitado',        start: '15-jun-2026',  end: '15-jul-2026',  status: 'AL CORRIENTE' },
  { name: 'Daniel Jiménez',               plan: 'M ilimitado',        start: '18-may-2026',  end: '17-jun-2026',  status: 'VENCIDO' },
  { name: 'Eduardo Ixmatlahua Rivera',    plan: 'M ilimitado',        start: '10-jun-2026',  end: '10-jul-2026',  status: 'AL CORRIENTE' },
  { name: 'Mariana García Kuri',          plan: 'M ilimitado',        start: '9-jun-2026',   end: '9-jul-2026',   status: 'AL CORRIENTE' },
  { name: 'Dalia Ibarra',                 plan: 'M ilimitado',        start: '4-jun-2026',   end: '4-jul-2026',   status: 'AL CORRIENTE' },
  { name: 'Adrián Delgado',               plan: 'M ilimitado',        start: '15-jun-2026',  end: '30-jun-2026',  status: 'AL CORRIENTE' },
  { name: 'Alejandro Sandoval',           plan: 'M ilimitado',        start: '25-may-2026',  end: '24-jun-2026',  status: 'AL CORRIENTE' },
  { name: 'Pablo Gallardo',               plan: 'M ilimitado',        start: '25-may-2026',  end: '24-jun-2026',  status: 'AL CORRIENTE' },
  { name: 'Daniela Castillo',             plan: 'M 12 clases',        start: '26-may-2026',  end: '25-jun-2026',  status: 'AL CORRIENTE' },
  { name: 'Andrea Castillo',              plan: 'M 12 clases',        start: '26-may-2026',  end: '25-jun-2026',  status: 'AL CORRIENTE' },
  { name: 'Roberto Ruíz Medina',          plan: 'M ilimitado',        start: '4-jun-2026',   end: '4-jul-2026',   status: 'AL CORRIENTE' },
  { name: 'Carlos Yotan Diaz',            plan: 'M ilimitado',        start: '4-mar-2026',   end: '3-abr-2026',   status: 'VENCIDO' },
  { name: 'Melissa Caballero',            plan: 'M ilimitado',        start: '9-jun-2026',   end: '9-jul-2026',   status: 'AL CORRIENTE' },
  { name: 'Uriel Rodriguez Servín',       plan: 'M 12 clases',        start: '13-may-2026',  end: '12-jun-2026',  status: 'VENCIDO' },
  { name: 'Julio Morales',                plan: 'M 1/2 anual',        start: '10-dic-2025',  end: '8-jun-2026',   status: 'VENCIDO' },
  { name: 'Eduardo Villanueva',           plan: 'M 8 clases',         start: '5-jun-2026',   end: '5-jul-2026',   status: 'AL CORRIENTE' },
  { name: 'Cynthia Karen Acosta Díaz',    plan: 'M ilimitado',        start: '9-may-2026',   end: '8-jun-2026',   status: 'VENCIDO' },
  { name: 'Gabriela Cruz',                plan: 'M ilimitado',        start: '4-abr-2026',   end: '4-may-2026',   status: 'VENCIDO' },
  { name: 'Alondra Amelia Pola Ramírez',  plan: 'M ilimitado',        start: '11-mar-2026',  end: '10-abr-2026',  status: 'VENCIDO' },
  { name: 'Alison Adriana Pola Ramírez',  plan: 'M ilimitado',        start: '11-mar-2026',  end: '10-abr-2026',  status: 'VENCIDO' },
  { name: 'Jose Esli Ortiz Rojas',        plan: 'M ilimitado',        start: '21-abr-2026',  end: '21-may-2026',  status: 'VENCIDO' },
  { name: 'Andrés Barreiro Saldaña',      plan: 'M ilimitado',        start: '20-may-2026',  end: '19-jun-2026',  status: 'POR VENCER' },
  { name: 'Nadia Rodriguez',              plan: 'M ilimitado',        start: '14-mar-2026',  end: '13-abr-2026',  status: 'VENCIDO' },
  { name: 'Kris de Leon',                 plan: 'M ilimitado',        start: '16-jun-2026',  end: '16-jul-2026',  status: 'AL CORRIENTE' },
  { name: 'Sandra Paz',                   plan: 'M ilimitado',        start: '26-may-2026',  end: '25-jun-2026',  status: 'AL CORRIENTE' },
  { name: 'Alejandro Hernández',          plan: 'M ilimitado',        start: '26-may-2026',  end: '25-jun-2026',  status: 'AL CORRIENTE' },
  { name: 'Etah Chen',                    plan: 'M ilimitado',        start: '18-mar-2026',  end: '17-abr-2026',  status: 'VENCIDO' },
  { name: 'Marina Franco',                plan: 'M ilimitado',        start: '29-abr-2026',  end: '29-may-2026',  status: 'VENCIDO' },
  { name: 'Claudio Torres',               plan: 'M ilimitado',        start: '20-mar-2026',  end: '19-abr-2026',  status: 'VENCIDO' },
  { name: 'Vanessa Guckel',               plan: 'M ilimitado',        start: '26-may-2026',  end: '25-jun-2026',  status: 'AL CORRIENTE' },
  { name: 'Carolina Cano',                plan: 'M ilimitado',        start: '23-mar-2026',  end: '22-abr-2026',  status: 'VENCIDO' },
  { name: 'Naomi Arriaga',                plan: 'M ilimitado',        start: '30-may-2026',  end: '29-jun-2026',  status: 'AL CORRIENTE' },
  { name: 'Dagoberto Guzmán Nava',        plan: 'M ilimitado',        start: '28-may-2026',  end: '27-jun-2026',  status: 'AL CORRIENTE' },
  { name: 'Flor Guzmán',                  plan: 'M ilimitado',        start: '24-may-2026',  end: '23-jun-2026',  status: 'AL CORRIENTE' },
  { name: 'Gilberto Saldivar',            plan: 'M ilimitado',        start: '9-jun-2026',   end: '9-jul-2026',   status: 'AL CORRIENTE' },
  { name: 'Katia Beltrán',                plan: 'M ilimitado',        start: '6-may-2026',   end: '5-jun-2026',   status: 'VENCIDO' },
  { name: 'Paty Talledos',                plan: 'M ilimitado',        start: '25-mar-2026',  end: '24-abr-2026',  status: 'VENCIDO' },
  { name: 'Fernando Martinez Herrera',    plan: 'M ilimitado',        start: '31-mar-2026',  end: '30-abr-2026',  status: 'VENCIDO' },
  { name: 'Carmen Marisol Vicente Garnica', plan: 'M ilimitado',      start: '6-jun-2026',   end: '6-jul-2026',   status: 'AL CORRIENTE' },
  { name: 'Salvador Domínguez',           plan: 'M ilimitado',        start: '8-abr-2026',   end: '8-may-2026',   status: 'VENCIDO' },
  { name: 'Ignacio Perry',                plan: 'M ilimitado',        start: '10-jun-2026',  end: '10-jul-2026',  status: 'AL CORRIENTE' },
  { name: 'Ulises Espitia',               plan: 'M ilimitado',        start: '12-may-2026',  end: '11-jun-2026',  status: 'VENCIDO' },
  { name: 'Carlos Estévez',               plan: 'M ilimitado',        start: '13-may-2026',  end: '12-jun-2026',  status: 'VENCIDO' },
  { name: 'Julián David Benítez',         plan: 'M ilimitado',        start: '15-abr-2026',  end: '15-may-2026',  status: 'VENCIDO' },
  { name: 'Carlos Pablo Rodríguez',       plan: 'M 12 clases',        start: '26-may-2026',  end: '25-jun-2026',  status: 'AL CORRIENTE' },
  { name: 'Dinora A. Benitez',            plan: 'M ilimitado',        start: '3-jun-2026',   end: '3-jul-2026',   status: 'AL CORRIENTE' },
  { name: 'Samara Luján Choi',            plan: 'M 12 clases',        start: '20-may-2026',  end: '19-jun-2026',  status: 'POR VENCER' },
  { name: 'Erick Barajas Vergara',        plan: 'M ilimitado',        start: '20-abr-2026',  end: '20-may-2026',  status: 'VENCIDO' },
  { name: 'Carolina Rubio',               plan: 'M ilimitado',        start: '28-may-2026',  end: '27-jun-2026',  status: 'AL CORRIENTE' },
  { name: 'Isela Flores',                 plan: 'M 8 clases',         start: '5-may-2026',   end: '4-jun-2026',   status: 'VENCIDO' },
  { name: 'Leon Alejandro García Rubio',  plan: 'M ilimitado',        start: '8-jun-2026',   end: '8-jul-2026',   status: 'AL CORRIENTE' },
  { name: 'Victoria Franco',              plan: 'M ilimitado',        start: '4-may-2026',   end: '3-jun-2026',   status: 'VENCIDO' },
  { name: 'Regina Franco',                plan: 'M ilimitado',        start: '4-may-2026',   end: '3-jun-2026',   status: 'VENCIDO' },
  { name: 'Juan Ignacio García Martínez', plan: 'M 12 clases',        start: '9-may-2026',   end: '8-jun-2026',   status: 'VENCIDO' },
  { name: 'Brenda Daniela Marín Zuñiga',  plan: 'M ilimitado',        start: '11-may-2026',  end: '10-jun-2026',  status: 'VENCIDO' },
  { name: 'Yovana Ortiz Rosas',           plan: 'M 12 clases',        start: '12-may-2026',  end: '11-jun-2026',  status: 'VENCIDO' },
  { name: 'Gerardo Gutiérrez',            plan: 'M ilimitado',        start: '18-may-2026',  end: '17-jun-2026',  status: 'VENCIDO' },
  { name: 'Rodrigo Hernández',            plan: 'M 12 clases',        start: '20-may-2026',  end: '19-jun-2026',  status: 'POR VENCER' },
  { name: 'Franciso Javier Montalvo',     plan: 'M ilimitado',        start: '22-may-2026',  end: '21-jun-2026',  status: 'POR VENCER' },
  { name: 'Lorenzo Sileom',               plan: 'M 12 clases',        start: '25-may-2026',  end: '24-jun-2026',  status: 'AL CORRIENTE' },
  { name: 'Brayan Téllez Romero',         plan: 'M ilimitado',        start: '27-may-2026',  end: '26-jun-2026',  status: 'AL CORRIENTE' },
  { name: 'Kimverly Valencia',            plan: 'M ilimitado',        start: '28-may-2026',  end: '27-jun-2026',  status: 'AL CORRIENTE' },
  { name: 'Esteban Zambrano',             plan: 'M ilimitado',        start: '28-may-2026',  end: '27-jun-2026',  status: 'AL CORRIENTE' },
  { name: 'Karen Romero',                 plan: 'M ilimitado',        start: '21-may-2026',  end: '20-jun-2026',  status: 'POR VENCER' },
  { name: 'Eduardo Mendoza',              plan: 'M ilimitado',        start: '1-jun-2026',   end: '1-jul-2026',   status: 'AL CORRIENTE' },
  { name: 'Eunice Hernández',             plan: 'M ilimitado',        start: '1-jun-2026',   end: '1-jul-2026',   status: 'AL CORRIENTE' },
  { name: 'Roman Arturo García Hernandez', plan: 'M ilimitado',       start: '1-jun-2026',   end: '1-jul-2026',   status: 'AL CORRIENTE' },
  { name: 'Eduardo Lopez',                plan: 'M ilimitado',        start: '2-jun-2026',   end: '2-jul-2026',   status: 'AL CORRIENTE' },
  { name: 'Laura Martinez',               plan: 'M ilimitado',        start: '2-jun-2026',   end: '2-jul-2026',   status: 'AL CORRIENTE' },
  { name: 'Monica Torres Alfaro',         plan: 'M ilimitado',        start: '2-jun-2026',   end: '2-jul-2026',   status: 'AL CORRIENTE' },
  { name: 'Ever Daniel Monroy Serna',     plan: 'M 8 clases',         start: '1-jun-2026',   end: '1-jul-2026',   status: 'AL CORRIENTE' },
  { name: 'Joel Philip Garcia',           plan: 'M ilimitado',        start: '5-jun-2026',   end: '5-jul-2026',   status: 'AL CORRIENTE' },
  { name: 'Ivan Arellano Martinez',       plan: 'M ilimitado',        start: '9-jun-2026',   end: '9-jul-2026',   status: 'AL CORRIENTE' },
  { name: 'Iliana Gama Orozco',           plan: 'M ilimitado',        start: '9-jun-2026',   end: '9-jul-2026',   status: 'AL CORRIENTE' },
  { name: 'Ricardo Montoya Mendez',       plan: 'M ilimitado',        start: '9-jun-2026',   end: '9-jul-2026',   status: 'AL CORRIENTE' },
  { name: 'Ilya Martinez Hernández',      plan: 'M ilimitado',        start: '9-jun-2026',   end: '9-jul-2026',   status: 'AL CORRIENTE' },
  { name: 'Fernando Santiago Cruz',       plan: 'M ilimitado',        start: '16-jun-2026',  end: '16-jul-2026',  status: 'AL CORRIENTE' },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function normalize(str) {
  return str.toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]/g, '')
    .trim();
}

const MONTHS = { ene:1,feb:2,mar:3,abr:4,may:5,mayo:5,jun:6,junio:6,jul:7,ago:8,sep:9,oct:10,nov:11,dic:12 };

function parseDate(str) {
  if (!str) return null;
  const parts = str.trim().split('-');
  if (parts.length !== 3) return null;
  const [d, m, y] = parts;
  const month = MONTHS[m.toLowerCase()];
  if (!month) return null;
  const day   = String(d).padStart(2, '0');
  const mon   = String(month).padStart(2, '0');
  return `${y}-${mon}-${day}`;
}

function mapPlan(plan) {
  const p = plan.toLowerCase();
  if (p.includes('8 clases'))  return '2_pass';
  if (p.includes('12 clases')) return '3_pass';
  if (p.includes('16 clases')) return '3_pass';
  return 'full_pass'; // ilimitado, anual, 1/2 anual, niños
}

function mapStatus(status) {
  return status === 'VENCIDO' ? 'expired' : 'active';
}

// ─── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  console.log('Obteniendo usuarios de Supabase...');
  const { data: existing, error } = await supabase.from('users').select('*');
  if (error) { console.error('Error:', error.message); process.exit(1); }
  console.log(`  → ${existing.length} usuarios existentes\n`);

  const existingMap = new Map();
  for (const u of existing) {
    existingMap.set(normalize(u.name), u);
  }

  const now = new Date().toISOString();
  let updated = 0, created = 0, skipped = 0;

  for (const row of SHEET_DATA) {
    const key       = normalize(row.name);
    const startDate = parseDate(row.start);
    const renewalDate = parseDate(row.end);
    const membershipType   = mapPlan(row.plan);
    const membershipStatus = mapStatus(row.status);

    if (!startDate || !renewalDate) {
      console.log(`⚠ Fecha inválida para ${row.name}: start=${row.start} end=${row.end}`);
      skipped++;
      continue;
    }

    const match = existingMap.get(key);

    if (match) {
      // ── Actualizar usuario existente ─────────────────────────────────────
      const { error: updateErr } = await supabase
        .from('users')
        .update({ startDate, renewalDate, membershipType, membershipStatus, updatedAt: now })
        .eq('id', match.id);

      if (updateErr) {
        console.log(`✗ Error actualizando ${row.name}: ${updateErr.message}`);
      } else {
        console.log(`✓ Actualizado: ${row.name} → ${renewalDate} (${membershipType})`);
        updated++;
      }
    } else {
      // ── Crear usuario nuevo ───────────────────────────────────────────────
      const id  = randomUUID();
      const qr  = `PP-${randomUUID()}`;
      const paymentDay = parseInt(renewalDate.split('-')[2], 10);

      const { error: insertErr } = await supabase.from('users').insert({
        id,
        name: row.name,
        membershipType,
        membershipStatus,
        paymentDay,
        startDate,
        renewalDate,
        qrCode: qr,
        createdAt: now,
        updatedAt: now,
      });

      if (insertErr) {
        console.log(`✗ Error creando ${row.name}: ${insertErr.message}`);
      } else {
        console.log(`+ Creado:     ${row.name} → ${renewalDate} (${membershipType})`);
        created++;
      }
    }
  }

  console.log(`\n─────────────────────────────────`);
  console.log(`✓ Actualizados: ${updated}`);
  console.log(`+ Creados:      ${created}`);
  console.log(`⚠ Saltados:     ${skipped}`);
  console.log(`Total procesados: ${updated + created + skipped} / ${SHEET_DATA.length}`);
}

main().catch(console.error);
