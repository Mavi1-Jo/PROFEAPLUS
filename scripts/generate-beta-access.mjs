#!/usr/bin/env node
/**
 * PROFE A+ — HELPER DE ACCESO SEGURO PARA BETA WAVE 1
 *
 * Genera o revoca credenciales temporales bajo demanda para los slots beta T01–T04
 * utilizando Supabase Admin API. No persiste contraseñas en disco ni en Git.
 *
 * Uso:
 *   node scripts/generate-beta-access.mjs T01
 *   node scripts/generate-beta-access.mjs --revoke T01
 */

import dotenv from 'dotenv';
import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: '.env.local' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('[ERROR] Faltan variables NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env.local');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: { persistSession: false }
});

const VALID_SLOTS = {
  T01: 'beta.teacher.t01@profeaplus.test',
  T02: 'beta.teacher.t02@profeaplus.test',
  T03: 'beta.teacher.t03@profeaplus.test',
  T04: 'beta.teacher.t04@profeaplus.test'
};

const STAGING_URL = 'https://profeaplus-fbniwfd9j-mavi-innovaitions-projects.vercel.app';

function printUsage() {
  console.log('Uso:');
  console.log('  node scripts/generate-beta-access.mjs <T01|T02|T03|T04>');
  console.log('  node scripts/generate-beta-access.mjs --revoke <T01|T02|T03|T04>');
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    printUsage();
    process.exit(1);
  }

  const isRevoke = args[0] === '--revoke';
  const slotArg = (isRevoke ? args[1] : args[0])?.toUpperCase();

  if (!slotArg || !VALID_SLOTS[slotArg]) {
    console.error(`[ERROR] Slot no válido: "${slotArg}". Slots autorizados: T01, T02, T03, T04`);
    process.exit(1);
  }

  const email = VALID_SLOTS[slotArg];

  const { data: usersData, error: listError } = await supabase.auth.admin.listUsers();
  if (listError) {
    console.error('[ERROR] Error al consultar usuarios en Supabase Auth:', listError.message);
    process.exit(1);
  }

  const user = usersData.users.find(u => u.email === email);
  if (!user) {
    console.error(`[ERROR] No se encontró el usuario en Supabase Auth para el email ${email}`);
    process.exit(1);
  }

  if (isRevoke) {
    const unguessablePassword = crypto.randomBytes(16).toString('hex') + '#Revoked2026!';
    const { error: updateError } = await supabase.auth.admin.updateUserById(user.id, {
      password: unguessablePassword
    });
    if (updateError) {
      console.error('[ERROR] Error al revocar credencial:', updateError.message);
      process.exit(1);
    }
    console.log(`\n======================================================`);
    console.log(`[ACCESO REVOCADO] Slot ${slotArg} (${email})`);
    console.log(`La credencial temporal ha sido invalidada y sobrescrita.`);
    console.log(`======================================================\n`);
    return;
  }

  // Generar contraseña temporal segura
  const tempPassword = 'Beta!' + crypto.randomBytes(12).toString('base64url') + '#2026';

  const { error: updateError } = await supabase.auth.admin.updateUserById(user.id, {
    password: tempPassword
  });

  if (updateError) {
    console.error('[ERROR] Error al actualizar credencial temporal:', updateError.message);
    process.exit(1);
  }

  console.log(`\n======================================================`);
  console.log(`PROFE A+ — CREDENCIAL TEMPORAL GENERADA BAJO DEMANDA`);
  console.log(`Slot Beta:           ${slotArg}`);
  console.log(`Email de Acceso:     ${email}`);
  console.log(`Password Temporal:   ${tempPassword}`);
  console.log(`URL de Acceso:       ${STAGING_URL}/login`);
  console.log(`======================================================`);
  console.log(`INSTRUCCIONES PARA EL OWNER:`);
  console.log(`1. Entrega estos datos al participante por canal privado y seguro.`);
  console.log(`2. NO guardes esta contraseña en Git ni en archivos de documentación.`);
  console.log(`3. Al terminar la sesión, ejecuta: node scripts/generate-beta-access.mjs --revoke ${slotArg}`);
  console.log(`======================================================\n`);
}

main().catch(err => {
  console.error('[ERROR]', err.message);
  process.exit(1);
});
