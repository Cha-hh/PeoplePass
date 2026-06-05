// ─── IMPORTACIÓN MASIVA DE USUARIOS DESDE GOOGLE SHEETS ──────────────────────
// Ejecutar con: node scripts/import-users.mjs
// Importa 32 usuarios directamente a Supabase con QR únicos generados.
// NO envía correos — los QRs se mandan manualmente desde el perfil de cada usuario.

import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';

const SUPABASE_URL      = 'https://leouxhiftwsxnokupssq.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imxlb3V4aGlmdHdzeG5va3Vwc3NxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzgxMDUwMTksImV4cCI6MjA5MzY4MTAxOX0.BaanFTrxBhpwkViY8Xi9Yp7Ci4gZJomeTUWaQjgJik4';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Normaliza teléfonos: quita espacios, guiones y paréntesis
const tel = (t) => t ? t.replace(/[\s\-().+]/g, '').replace(/^52/, '') : null;

// Genera QR único con prefijo People Pass
const qr  = () => `PP-${randomUUID()}`;
const id  = () => randomUUID();
const now = () => new Date().toISOString().replace('T', 'T').slice(0, 23);

// Membresía según el texto del form
const tipo = (t) => {
  if (t === 'Ilimitado')     return 'full_pass';
  if (t === '3 por semana')  return '3_pass';
  if (t === '2 por semana')  return '2_pass';
  return 'full_pass';
};

// Todos pagan día 1 → próxima renovación: 1 de junio 2026
const RENEWAL   = '2026-06-01';
const PAY_DAY   = 1;

// Limpia contacto de emergencia "NA" o vacío
const ecNombre = (n) => (!n || n === 'NA') ? null : n;
const ecTel    = (t) => (!t || t === 'NA') ? null : tel(t);

// ─── 32 USUARIOS DEL SHEET ────────────────────────────────────────────────────
const usuarios = [
  { name: 'Carmen Marisol Vicente Garnica',           email: 'solviga97@gmail.com',                    phone: tel('5559971514'), membership: 'Ilimitado',      start: '2026-05-13', ec_name: 'José Alfonso (hermano)',               ec_phone: ecTel('9512688037') },
  { name: 'Katia Beltrán Mendoza',                    email: 'katia.beltranmendoza@gmail.com',          phone: tel('5545448322'), membership: 'Ilimitado',      start: '2026-05-13', ec_name: 'Gilberto Saldivar Silva',               ec_phone: ecTel('5547653151') },
  { name: 'Alejandro Sandoval',                       email: 'alexss_10@hotmail.com',                   phone: tel('5523808612'), membership: 'Ilimitado',      start: '2026-05-13', ec_name: 'Eva Sandoval',                          ec_phone: ecTel('5527665504') },
  { name: 'Adrián Delgado',                           email: 'adrian.bio@gmail.com',                    phone: tel('4777301806'), membership: 'Ilimitado',      start: '2026-05-13', ec_name: 'Claudia Pérez',                         ec_phone: ecTel('4727371167') },
  { name: 'Cesar Dominguez',                          email: 'cdominguezalmada87@gmail.com',            phone: tel('5540095579'), membership: 'Ilimitado',      start: '2026-05-13', ec_name: 'Nohemi Dominguez Almada',               ec_phone: ecTel('5549553016') },
  { name: 'Gilberto Antonio Saldivar Silva',          email: 'gilbertoantonio.saldivar@gmail.com',      phone: tel('5547653151'), membership: 'Ilimitado',      start: '2026-05-13', ec_name: 'Katia Beltran (esposa)',                ec_phone: ecTel('5545448322') },
  { name: 'Xóchitl Jiménez',                         email: 'xjima03@gmail.com',                       phone: tel('5540485380'), membership: '3 por semana',   start: '2026-05-13', ec_name: 'Jacobo Barrera',                        ec_phone: ecTel('5540485380') },
  { name: 'Naomi Haydee Arriaga',                     email: 'al2223035454@azc.uam.mx',                 phone: tel('7331384927'), membership: 'Ilimitado',      start: '2026-05-13', ec_name: 'Madre',                                 ec_phone: ecTel('13123667001') },
  { name: 'Ulises Uriel Espitia Vazquez del Mercado', email: 'ulisesespitia462@gmail.com',              phone: tel('5547918521'), membership: 'Ilimitado',      start: '2026-05-13', ec_name: 'Monserrat Vazquez del Mercado Zuñiga',  ec_phone: ecTel('5520918377') },
  { name: 'Germán Campos Arana',                      email: 'german.campos.arana@gmail.com',           phone: tel('5564562538'), membership: 'Ilimitado',      start: '2026-05-13', ec_name: 'Maria Isaias Baltazar Arana',           ec_phone: ecTel('5512568633') },
  { name: 'Cynthia Karen Acosta Diaz',                email: 'ckacostad@gmail.com',                     phone: tel('5510072556'), membership: 'Ilimitado',      start: '2026-05-13', ec_name: 'Elizabeth Zárate Díaz',                 ec_phone: ecTel('5613139666') },
  { name: 'Cesar Eduardo Villanueva Jimenez',         email: 'eduardovanhel@gmail.com',                 phone: tel('5525503056'), membership: '2 por semana',   start: '2026-05-14', ec_name: 'Blanca Miriam Jimenez',                 ec_phone: ecTel('5531307249') },
  { name: 'Tamara López Villegas',                    email: 'tamara_lov5@hotmail.com',                 phone: tel('5510691148'), membership: 'Ilimitado',      start: '2026-05-14', ec_name: 'Alejandrina Villegas Palacios',          ec_phone: ecTel('5510691148') },
  { name: 'Daniela Castillo Chávez',                  email: 'dani.castillo910@icloud.com',             phone: tel('7751259776'), membership: '3 por semana',   start: '2026-05-15', ec_name: 'Andrea Castillo (hermana)',             ec_phone: ecTel('7757595139') },
  { name: 'Melisa Belem Caballero Coronel',           email: 'melbcc7@gmail.com',                       phone: tel('5522722747'), membership: 'Ilimitado',      start: '2026-05-15', ec_name: 'Jael Adrian Sosa Correa',               ec_phone: ecTel('5522539400') },
  { name: 'Kiana Samara Lujan Choy',                  email: 'choy_thru@hotmail.com',                   phone: tel('5591688398'), membership: '3 por semana',   start: '2026-05-15', ec_name: 'Padre',                                 ec_phone: ecTel('5537170846') },
  { name: 'Alfredo Escalante Ramírez',                email: 'ches_k69@hotmail.com',                    phone: tel('5518136501'), membership: 'Ilimitado',      start: '2026-05-15', ec_name: 'Gabriela Fernández',                    ec_phone: ecTel('5523042491') },
  { name: 'Ignacio Perry Lopez-Hermida',              email: 'ignacioperrylh@gmail.com',                phone: tel('5574658079'), membership: 'Ilimitado',      start: '2026-05-15', ec_name: null,                                    ec_phone: null },
  { name: 'Patricio Espartaco',                       email: 'espartacodiazg@gmail.com',                phone: tel('5636238335'), membership: 'Ilimitado',      start: '2026-05-15', ec_name: 'Hermano',                               ec_phone: ecTel('5543469730') },
  { name: 'Juan Roberto Ruiz Medina',                 email: 'robertmetal2806@gmail.com',               phone: tel('5513826625'), membership: 'Ilimitado',      start: '2026-05-15', ec_name: 'Dalia Ibarra Casillas',                 ec_phone: ecTel('5514966838') },
  { name: 'Abdiel Gómez Morales',                     email: 'abdi1107gm@gmail.com',                    phone: tel('5518330582'), membership: '3 por semana',   start: '2026-05-15', ec_name: 'Yadira Pérez',                          ec_phone: ecTel('5560553336') },
  { name: 'Gabriela Benitez Morales',                 email: 'gbenitez873@gmail.com',                   phone: tel('5513921793'), membership: '2 por semana',   start: '2026-05-15', ec_name: 'Alan Benitez Morales',                  ec_phone: ecTel('5534998664') },
  { name: 'Dagoberto Guzmán Nava',                    email: 'superdaguito@gmail.com',                  phone: tel('5630113970'), membership: 'Ilimitado',      start: '2026-05-15', ec_name: 'Hermano',                               ec_phone: ecTel('5616823091') },
  { name: 'Nelly Moreno',                             email: 'comoesne@gmail.com',                      phone: tel('5615671220'), membership: 'Ilimitado',      start: '2026-05-15', ec_name: 'Alejandro Martínez',                    ec_phone: ecTel('5637174890') },
  { name: 'Pablo Set Gallardo',                       email: 'psgg04@gmail.com',                        phone: tel('5527295312'), membership: 'Ilimitado',      start: '2026-05-15', ec_name: 'Madre',                                 ec_phone: ecTel('5554014789') },
  { name: 'Dalia Ibarra Casillas',                    email: 'daliaicas@gmail.com',                     phone: tel('5514966838'), membership: 'Ilimitado',      start: '2026-05-15', ec_name: 'Juan Roberto Ruiz Medina',              ec_phone: ecTel('5513826625') },
  { name: 'Andrés Barreiro Saldaña',                  email: 'barreiroandres01@gmail.com',              phone: tel('5581942527'), membership: 'Ilimitado',      start: '2026-05-15', ec_name: 'Jennifer Olivares López',               ec_phone: ecTel('5620792406') },
  { name: 'Magdalena Isela Flores Nicolás',           email: 'ise.flores15@gmail.com',                  phone: tel('5620373177'), membership: '2 por semana',   start: '2026-05-15', ec_name: 'Maribel Flores Nicolás',                ec_phone: ecTel('5564563302') },
  { name: 'Daniel Jiménez',                           email: 'dannielojt@icloud.com',                   phone: tel('5511469285'), membership: 'Ilimitado',      start: '2026-05-15', ec_name: 'María Fernanda',                        ec_phone: ecTel('7296884142') },
  { name: 'Yovana Ortiz Rosas',                       email: 'yovanarosas06@gmail.com',                 phone: tel('5545789314'), membership: '3 por semana',   start: '2026-05-15', ec_name: 'Yutzil Ugalde Ortiz',                   ec_phone: ecTel('5522950481') },
  { name: 'Uriel Fernando Rodríguez',                 email: 'ufrodriguez@gmail.com',                   phone: tel('5551559749'), membership: '3 por semana',   start: '2026-05-15', ec_name: 'Rodrigo Yair Rodriguez',                ec_phone: ecTel('5574784008') },
  { name: 'Marle Tiscareño Martinez',                 email: 'mrl.tismar@gmail.com',                    phone: tel('5588014488'), membership: 'Ilimitado',      start: '2026-05-15', ec_name: 'Laura Martinez',                        ec_phone: ecTel('5514087991') },
];

async function main() {
  console.log(`\n🚀 Importando ${usuarios.length} usuarios a Supabase...\n`);

  // Primero verifica si ya existen usuarios con el mismo email para no duplicar
  const { data: existentes } = await supabase.from('users').select('email');
  const emailsExistentes = new Set((existentes || []).map(u => u.email).filter(Boolean));

  let importados = 0;
  let omitidos   = 0;
  const errores  = [];

  for (const u of usuarios) {
    if (u.email && emailsExistentes.has(u.email)) {
      console.log(`⏭  Omitido (ya existe): ${u.name}`);
      omitidos++;
      continue;
    }

    const timestamp = now();
    const usuario = {
      id:                   id(),
      name:                 u.name,
      email:                u.email || null,
      phone:                u.phone || null,
      membershipType:       tipo(u.membership),
      membershipStatus:     'active',
      paymentDay:           PAY_DAY,
      startDate:            u.start,
      renewalDate:          RENEWAL,
      qrCode:               qr(),
      photoUri:             null,
      visitDays:            null,
      emergencyContactName:  ecNombre(u.ec_name),
      emergencyContactPhone: u.ec_phone || null,
      createdAt:            timestamp,
      updatedAt:            timestamp,
    };

    const { error } = await supabase.from('users').insert(usuario);

    if (error) {
      console.error(`❌ Error con ${u.name}: ${error.message}`);
      errores.push({ nombre: u.name, error: error.message });
    } else {
      console.log(`✅ ${u.name} — ${tipo(u.membership)} — QR: ${usuario.qrCode}`);
      importados++;
    }
  }

  console.log(`\n${'─'.repeat(50)}`);
  console.log(`✅ Importados:  ${importados}`);
  console.log(`⏭  Omitidos:    ${omitidos} (ya existían)`);
  if (errores.length > 0) {
    console.log(`❌ Con error:   ${errores.length}`);
    errores.forEach(e => console.log(`   • ${e.nombre}: ${e.error}`));
  }
  console.log(`${'─'.repeat(50)}\n`);
}

main().catch(console.error);
