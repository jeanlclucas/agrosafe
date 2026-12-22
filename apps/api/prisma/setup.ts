/**
 * Cria o usuário e o banco definidos em DATABASE_URL num PostgreSQL já instalado.
 * Pode ser executado de novo: atualiza a senha do usuário e mantém os dados.
 */
import { existsSync } from 'node:fs';
import { createDb } from '../src/lib/db';

const envFile = new URL('../../../.env', import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);
if (!process.env.DATABASE_URL) throw new Error('Defina DATABASE_URL no .env');

const url = new URL(process.env.DATABASE_URL);
const user = decodeURIComponent(url.username);
const password = decodeURIComponent(url.password);
const database = decodeURIComponent(url.pathname.slice(1));
const superuser = process.env.PGUSER ?? 'postgres';

// CREATE ROLE e CREATE DATABASE não aceitam parâmetros, então os valores são escapados aqui
const identifier = (value: string) => `"${value.replaceAll('"', '""')}"`;
const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;

/** Lê a senha mostrando só asteriscos. */
function askPassword(question: string): Promise<string> {
  const { stdin, stdout } = process;
  if (!stdin.isTTY) throw new Error('Execute este comando direto em um terminal.');

  return new Promise((resolve, reject) => {
    let typed = '';
    const finish = () => {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write('\n');
    };
    const onData = (chunk: string) => {
      // Setas e outras teclas especiais chegam como sequências que começam com ESC
      // eslint-disable-next-line no-control-regex
      for (const char of chunk.replace(/\u001b(?:[[O][0-9;?]*[ -/]*[@-~])?/g, '')) {
        if (char === '\r' || char === '\n') {
          finish();
          return resolve(typed);
        }
        if (char === '\u0003') {
          finish();
          return reject(new Error('Cancelado.'));
        }
        if (char === '\b' || char === '\u007f') {
          if (typed) stdout.write('\b \b');
          typed = typed.slice(0, -1);
        } else if (char >= ' ') {
          typed += char;
          stdout.write('*');
        }
      }
    };
    stdout.write(question);
    stdin.setEncoding('utf8');
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on('data', onData);
  });
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
// 28P01 é o código do PostgreSQL para senha recusada, igual em qualquer idioma
const isWrongPassword = (error: unknown) => /28P01|P1000/.test(messageOf(error));

/** Conecta como superusuário; no terminal, permite três tentativas de senha. */
async function connectAsAdmin() {
  const admin = new URL(url);
  admin.username = superuser;
  admin.pathname = '/postgres';

  for (let attempt = 1; ; attempt++) {
    const typed = process.env.PGPASSWORD ?? (await askPassword(`Senha do usuário ${superuser}: `));
    if (!typed) {
      if (attempt === 3 || process.env.PGPASSWORD === '')
        throw new Error('Nenhuma senha informada.');
      console.error('Nenhuma senha informada. Tente de novo.');
      continue;
    }
    admin.password = encodeURIComponent(typed);
    const db = createDb(admin.href);
    try {
      await db.$queryRaw`SELECT 1`;
      return db;
    } catch (error) {
      await db.$disconnect();
      if (!isWrongPassword(error) || process.env.PGPASSWORD || attempt === 3) throw error;
      console.error('Senha incorreta. Tente de novo.');
    }
  }
}

async function setup(): Promise<void> {
  if (user === superuser) throw new Error('Use no DATABASE_URL um usuário só do projeto.');

  const db = await connectAsAdmin();
  try {
    const roles = await db.$queryRaw<unknown[]>`SELECT 1 FROM pg_roles WHERE rolname = ${user}`;
    // CREATEDB permite que os testes e as migrações usem bancos separados
    await db.$executeRawUnsafe(
      `${roles.length ? 'ALTER' : 'CREATE'} ROLE ${identifier(user)} LOGIN CREATEDB PASSWORD ${literal(password)}`,
    );
    const found = await db.$queryRaw<
      unknown[]
    >`SELECT 1 FROM pg_database WHERE datname = ${database}`;
    if (!found.length) {
      await db.$executeRawUnsafe(
        `CREATE DATABASE ${identifier(database)} OWNER ${identifier(user)}`,
      );
    }
    console.log(`Pronto: banco "${database}" e usuário "${user}".`);
  } finally {
    await db.$disconnect();
  }
}

try {
  await setup();
} catch (error) {
  const message = messageOf(error);
  console.error(
    isWrongPassword(error)
      ? `Senha do usuário ${superuser} incorreta.`
      : /ECONNREFUSED|reach database|P1001/i.test(message)
        ? `Não há PostgreSQL respondendo em ${url.host}.`
        : message,
  );
  process.exitCode = 1;
}
