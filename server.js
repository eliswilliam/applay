require("dotenv").config();
const path = require("path");
const express = require("express");
const cors = require("cors");
const { Pool, types } = require("pg");

types.setTypeParser(1082, (valor) => valor);

const app = express();
const port = process.env.PORT || 3000;

if (!process.env.DATABASE_URL) {
  console.error("Variavel DATABASE_URL nao definida no arquivo .env");
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false
  }
});

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));

function limparDigitos(valor) {
  return String(valor || "").replace(/\D/g, "");
}

function formatarCpf(valor) {
  const digitos = limparDigitos(valor);
  return digitos.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
}

function formatarCelular(valor) {
  const digitos = limparDigitos(valor);
  return digitos.replace(/^(\d{2})(\d{5})(\d{4})$/, "($1) $2-$3");
}

function validarCpf(cpf) {
  const digitos = limparDigitos(cpf);
  if (digitos.length !== 11 || /^(\d)\1{10}$/.test(digitos)) {
    return false;
  }

  let soma = 0;
  for (let i = 0; i < 9; i++) {
    soma += parseInt(digitos.charAt(i), 10) * (10 - i);
  }
  let resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;
  if (resto !== parseInt(digitos.charAt(9), 10)) return false;

  soma = 0;
  for (let i = 0; i < 10; i++) {
    soma += parseInt(digitos.charAt(i), 10) * (11 - i);
  }
  resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;
  return resto === parseInt(digitos.charAt(10), 10);
}

function validarNomeCompleto(nome) {
  const partes = String(nome || "").trim().split(/\s+/).filter(Boolean);
  return partes.length >= 2 && partes[0].length >= 2 && partes[partes.length - 1].length >= 2;
}

function validarIdadeMinima(dataIso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dataIso || ""))) {
    return false;
  }
  const [ano, mes, dia] = dataIso.split("-").map(Number);
  const nascimento = new Date(ano, mes - 1, dia);
  if (
    nascimento.getFullYear() !== ano ||
    nascimento.getMonth() !== mes - 1 ||
    nascimento.getDate() !== dia ||
    ano < 1900
  ) {
    return false;
  }

  const hoje = new Date();
  let idade = hoje.getFullYear() - ano;
  const diferencaMes = hoje.getMonth() - (mes - 1);
  if (diferencaMes < 0 || (diferencaMes === 0 && hoje.getDate() < dia)) {
    idade--;
  }
  return idade > 16;
}

function validarEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim());
}

function validarDadosCandidato(dados) {
  const { cpf, nome, celular, email, sexo, nascimento, skills } = dados || {};

  if (!cpf || !nome || !celular || !email || !sexo || !nascimento || !skills) {
    return "Todos os campos são obrigatórios.";
  }

  if (!validarCpf(cpf)) {
    return "Informe um CPF válido.";
  }

  if (!validarNomeCompleto(nome)) {
    return "Informe o nome completo (nome e sobrenome).";
  }

  if (limparDigitos(celular).length !== 11) {
    return "Informe um número de celular válido com DDD.";
  }

  if (!validarEmail(email)) {
    return "Informe um endereço de e-mail válido.";
  }

  if (!["Masculino", "Feminino"].includes(sexo)) {
    return "Selecione o sexo do candidato.";
  }

  if (!validarIdadeMinima(nascimento)) {
    return "O candidato deve ter mais de 16 anos de idade.";
  }

  const possuiHabilidade = Boolean(
    skills.html || skills.css || skills.js || skills.bootstrap
  );
  if (!possuiHabilidade) {
    return "Selecione no mínimo uma habilidade.";
  }

  return null;
}

function mapearCandidato(row) {
  const dataIso =
    row.nascimento instanceof Date
      ? row.nascimento.toISOString().split("T")[0]
      : String(row.nascimento).split("T")[0];

  return {
    id: String(row.id),
    cpf: formatarCpf(row.cpf),
    nome: row.nome,
    celular: formatarCelular(row.celular),
    email: row.email,
    sexo: row.sexo,
    nascimento: dataIso,
    skills: {
      html: row.skill_html,
      css: row.skill_css,
      js: row.skill_js,
      bootstrap: row.skill_bootstrap
    }
  };
}

async function inicializarBanco() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS candidatos (
      id SERIAL PRIMARY KEY,
      cpf VARCHAR(14) UNIQUE NOT NULL,
      nome VARCHAR(150) NOT NULL,
      celular VARCHAR(20) NOT NULL,
      email VARCHAR(150) NOT NULL,
      sexo VARCHAR(20) NOT NULL,
      nascimento DATE NOT NULL,
      skill_html BOOLEAN NOT NULL DEFAULT FALSE,
      skill_css BOOLEAN NOT NULL DEFAULT FALSE,
      skill_js BOOLEAN NOT NULL DEFAULT FALSE,
      skill_bootstrap BOOLEAN NOT NULL DEFAULT FALSE,
      criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

app.get("/api/candidatos/verificar-cpf", async (req, res) => {
  const cpfLimpo = limparDigitos(req.query.cpf);
  const ignorarId = req.query.ignorarId;

  if (cpfLimpo.length !== 11) {
    return res.json({ existe: false });
  }

  try {
    const consulta = ignorarId
      ? await pool.query(
          "SELECT id FROM candidatos WHERE regexp_replace(cpf, '\\D', '', 'g') = $1 AND id <> $2 LIMIT 1",
          [cpfLimpo, ignorarId]
        )
      : await pool.query(
          "SELECT id FROM candidatos WHERE regexp_replace(cpf, '\\D', '', 'g') = $1 LIMIT 1",
          [cpfLimpo]
        );

    res.json({ existe: consulta.rowCount > 0 });
  } catch (erro) {
    res.status(500).json({ erro: "Erro ao verificar CPF." });
  }
});

app.get("/api/candidatos", async (req, res) => {
  try {
    const resultado = await pool.query(
      "SELECT * FROM candidatos ORDER BY id ASC"
    );
    res.json(resultado.rows.map(mapearCandidato));
  } catch (erro) {
    res.status(500).json({ erro: "Erro ao buscar candidatos." });
  }
});

app.post("/api/candidatos", async (req, res) => {
  const erroValidacao = validarDadosCandidato(req.body);
  if (erroValidacao) {
    return res.status(400).json({ erro: erroValidacao });
  }

  const cpfLimpo = limparDigitos(req.body.cpf);
  const cpfFormatado = formatarCpf(cpfLimpo);
  const celularFormatado = formatarCelular(req.body.celular);
  const nomeLimpo = req.body.nome.trim().replace(/\s+/g, " ");
  const emailLimpo = req.body.email.trim().toLowerCase();
  const { sexo, nascimento, skills } = req.body;

  try {
    const existente = await pool.query(
      "SELECT id FROM candidatos WHERE regexp_replace(cpf, '\\D', '', 'g') = $1",
      [cpfLimpo]
    );
    if (existente.rowCount > 0) {
      return res.status(409).json({ erro: "Já existe um candidato cadastrado com este CPF." });
    }

    const resultado = await pool.query(
      `INSERT INTO candidatos
        (cpf, nome, celular, email, sexo, nascimento, skill_html, skill_css, skill_js, skill_bootstrap)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        cpfFormatado,
        nomeLimpo,
        celularFormatado,
        emailLimpo,
        sexo,
        nascimento,
        Boolean(skills.html),
        Boolean(skills.css),
        Boolean(skills.js),
        Boolean(skills.bootstrap)
      ]
    );

    res.status(201).json(mapearCandidato(resultado.rows[0]));
  } catch (erro) {
    if (erro.code === "23505") {
      return res.status(409).json({ erro: "Já existe um candidato cadastrado com este CPF." });
    }
    res.status(500).json({ erro: "Erro ao cadastrar candidato." });
  }
});

app.put("/api/candidatos/:id", async (req, res) => {
  const { id } = req.params;
  const erroValidacao = validarDadosCandidato(req.body);
  if (erroValidacao) {
    return res.status(400).json({ erro: erroValidacao });
  }

  const cpfLimpo = limparDigitos(req.body.cpf);
  const cpfFormatado = formatarCpf(cpfLimpo);
  const celularFormatado = formatarCelular(req.body.celular);
  const nomeLimpo = req.body.nome.trim().replace(/\s+/g, " ");
  const emailLimpo = req.body.email.trim().toLowerCase();
  const { sexo, nascimento, skills } = req.body;

  try {
    const existente = await pool.query(
      "SELECT id FROM candidatos WHERE regexp_replace(cpf, '\\D', '', 'g') = $1 AND id <> $2",
      [cpfLimpo, id]
    );
    if (existente.rowCount > 0) {
      return res.status(409).json({ erro: "Já existe outro candidato cadastrado com este CPF." });
    }

    const resultado = await pool.query(
      `UPDATE candidatos
       SET cpf = $1,
           nome = $2,
           celular = $3,
           email = $4,
           sexo = $5,
           nascimento = $6,
           skill_html = $7,
           skill_css = $8,
           skill_js = $9,
           skill_bootstrap = $10
       WHERE id = $11
       RETURNING *`,
      [
        cpfFormatado,
        nomeLimpo,
        celularFormatado,
        emailLimpo,
        sexo,
        nascimento,
        Boolean(skills.html),
        Boolean(skills.css),
        Boolean(skills.js),
        Boolean(skills.bootstrap),
        id
      ]
    );

    if (resultado.rowCount === 0) {
      return res.status(404).json({ erro: "Candidato não encontrado." });
    }

    res.json(mapearCandidato(resultado.rows[0]));
  } catch (erro) {
    if (erro.code === "23505") {
      return res.status(409).json({ erro: "Já existe outro candidato cadastrado com este CPF." });
    }
    res.status(500).json({ erro: "Erro ao atualizar candidato." });
  }
});

app.delete("/api/candidatos/:id", async (req, res) => {
  const { id } = req.params;
  try {
    const resultado = await pool.query(
      "DELETE FROM candidatos WHERE id = $1 RETURNING id",
      [id]
    );
    if (resultado.rowCount === 0) {
      return res.status(404).json({ erro: "Candidato não encontrado." });
    }
    res.json({ mensagem: "Candidato removido com sucesso." });
  } catch (erro) {
    res.status(500).json({ erro: "Erro ao remover candidato." });
  }
});

inicializarBanco()
  .then(() => {
    app.listen(port, () => {
      console.log(`Servidor rodando em http://localhost:${port}`);
    });
  })
  .catch((erro) => {
    console.error("Falha ao conectar ao Neon PostgreSQL:", erro.message);
    process.exit(1);
  });
