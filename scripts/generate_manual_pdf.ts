import fs from 'node:fs';
import path from 'node:path';
import { buildUserManualPdf } from '../server/manualPdf.ts';
import { MANUAL_META, MANUAL_SECTIONS } from '../shared/manualContent.ts';

function toMarkdown(): string {
  const lines: string[] = [
    `# ${MANUAL_META.productName} — ${MANUAL_META.documentTitle}`,
    '',
    `**Version:** ${MANUAL_META.version}  `,
    `**Updated:** ${MANUAL_META.updatedDate}  `,
    `**Audience:** ${MANUAL_META.audience}  `,
    `**PDF File:** \`docs/FirstGear_User_Manual.pdf\` (also downloadable inside the app at \`/api/v1/manual/pdf\`)`,
    '',
    '## Table of Contents',
    '',
    ...MANUAL_SECTIONS.map((s) => `- [${s.number}. ${s.title}](#${s.id})`),
    '',
  ];

  for (const s of MANUAL_SECTIONS) {
    lines.push(`---`, '', `## ${s.number}. ${s.title}`, '');
    lines.push(`*${s.summary}*`);
    lines.push(`**Roles:** ${s.roles.join(', ')}${s.route ? ` | **Route:** \`${s.route}\`` : ''}`, '');

    if (s.paragraphs) {
      for (const p of s.paragraphs) {
        lines.push(p, '');
      }
    }
    if (s.steps && s.steps.length > 0) {
      lines.push('### Step-by-Step Procedure', '');
      s.steps.forEach((step, idx) => lines.push(`${idx + 1}. ${step}`));
      lines.push('');
    }
    if (s.bullets && s.bullets.length > 0) {
      for (const b of s.bullets) lines.push(`- ${b}`);
      lines.push('');
    }
    if (s.table) {
      lines.push(`| ${s.table.headers.join(' | ')} |`);
      lines.push(`| ${s.table.headers.map(() => '---').join(' | ')} |`);
      for (const row of s.table.rows) {
        lines.push(`| ${row.join(' | ')} |`);
      }
      lines.push('');
    }
    if (s.callout) {
      lines.push(`> **${s.callout.title}:** ${s.callout.body}`, '');
    }
  }

  return lines.join('\n');
}

async function main() {
  const docsDir = path.resolve(process.cwd(), 'docs');
  if (!fs.existsSync(docsDir)) fs.mkdirSync(docsDir, { recursive: true });

  const pdfBuffer = await buildUserManualPdf();
  const pdfPath = path.join(docsDir, 'FirstGear_User_Manual.pdf');
  fs.writeFileSync(pdfPath, pdfBuffer);

  const mdPath = path.join(docsDir, 'USER_MANUAL.md');
  fs.writeFileSync(mdPath, toMarkdown(), 'utf8');

  console.log(`Generated ${pdfPath} (${pdfBuffer.length} bytes)`);
  console.log(`Generated ${mdPath}`);
}

main().catch((err) => {
  console.error('Failed to generate user manual:', err);
  process.exit(1);
});
