#!/usr/bin/env node
/**
 * FirstGear Safe Manual Database Cleanup / Reset Utility
 * NEVER runs automatically during normal application startup.
 * Requires explicit interactive confirmation and prints the exact database path affected.
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

const DB_FILE = path.resolve(process.cwd(), 'data', 'firstgear_db.json');

async function main() {
  console.log('\n=== FirstGear Manual Database Cleanup Utility ===');
  console.log(`Target database file: ${DB_FILE}`);
  if (!fs.existsSync(DB_FILE)) {
    console.log('No database file found at the target path. Nothing to clean.');
    return;
  }

  const raw = fs.readFileSync(DB_FILE, 'utf8');
  const db = JSON.parse(raw);

  console.log('\nCurrent record summary:');
  console.log(`- Users: ${db.users.length} (demo-tagged: ${db.users.filter((u) => u.isDemo).length})`);
  console.log(`- Learners: ${db.learnerProfiles.length}`);
  console.log(`- Enquiries: ${db.enquiries.length}`);
  console.log(`- Bookings: ${db.bookings.length}`);
  console.log(`- Invoices: ${db.invoices.length}`);
  console.log(`- Payments: ${db.payments.length}`);
  console.log(`- Vehicles: ${db.vehicles.length}`);

  console.log('\nChoose an option:');
  console.log('  1) Remove development/demo data only (preserves all real records)');
  console.log('  2) Remove a specific enquiry or test ticket by ID');
  console.log('  3) Reset entire DEVELOPMENT database (deletes database file after backup copy)');
  console.log('  4) Cancel');

  const rl = readline.createInterface({ input, output });
  try {
    const choice = (await rl.question('\nEnter choice (1-4): ')).trim();
    if (choice === '1') {
      const confirm = (await rl.question(`Type DELETE-DEMO to remove demo-tagged records from ${DB_FILE}: `)).trim();
      if (confirm !== 'DELETE-DEMO') {
        console.log('Confirmation did not match. Cancelled.');
        return;
      }
      let removed = 0;
      const strip = (arr) => {
        const kept = arr.filter((x) => !x.isDemo);
        removed += arr.length - kept.length;
        return kept;
      };
      db.users = strip(db.users);
      db.learnerProfiles = strip(db.learnerProfiles);
      db.enquiries = strip(db.enquiries);
      db.enrollments = strip(db.enrollments);
      db.vehicles = strip(db.vehicles);
      db.vehicleMaintenance = strip(db.vehicleMaintenance);
      db.bookings = strip(db.bookings);
      db.lessonRecords = strip(db.lessonRecords);
      db.theorySimSessions = strip(db.theorySimSessions);
      db.rtoApplications = strip(db.rtoApplications);
      db.invoices = strip(db.invoices);
      db.payments = strip(db.payments);
      db.meta.demoSeeded = false;
      fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
      console.log(`Removed ${removed} demo-tagged record(s). Real learner records and financial records preserved.`);
    } else if (choice === '2') {
      const id = (await rl.question('Enter exact enquiry ID or ticket ID: ')).trim();
      const hasEnq = db.enquiries.some((e) => e.id === id);
      const hasTkt = db.supportTickets.some((t) => t.id === id);
      if (!hasEnq && !hasTkt) {
        console.log('No matching enquiry or ticket found. Cancelled.');
        return;
      }
      const confirm = (await rl.question(`Type DELETE-${id} to confirm removal: `)).trim();
      if (confirm !== `DELETE-${id}`) {
        console.log('Confirmation did not match. Cancelled.');
        return;
      }
      db.enquiries = db.enquiries.filter((e) => e.id !== id);
      db.supportTickets = db.supportTickets.filter((t) => t.id !== id);
      fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
      console.log(`Removed record ${id}.`);
    } else if (choice === '3') {
      if (process.env.NODE_ENV === 'production') {
        console.error('Refusing full database reset while NODE_ENV=production.');
        return;
      }
      const confirm = (await rl.question(`Type RESET-DEV-DB to archive and reset ${DB_FILE}: `)).trim();
      if (confirm !== 'RESET-DEV-DB') {
        console.log('Confirmation did not match. Cancelled.');
        return;
      }
      const archive = `${DB_FILE}.archived.${Date.now()}`;
      fs.renameSync(DB_FILE, archive);
      console.log(`Archived previous database to ${archive}. A fresh clean database will initialize on next server start.`);
    } else {
      console.log('Cancelled. No changes made.');
    }
  } finally {
    rl.close();
  }
}

main().catch((err) => {
  console.error('Cleanup failed:', err);
  process.exit(1);
});
