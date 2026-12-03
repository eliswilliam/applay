const API_URL =
  window.location.protocol === "file:" ||
  (["localhost", "127.0.0.1"].includes(window.location.hostname) &&
    ["5500", "5501"].includes(window.location.port))
    ? "http://localhost:3000/api/candidatos"
    : "/api/candidatos";

let candidatos = [];
let instanciaModal = null;
let skillFiltroAtivo = "todas";
let modoVisualizacao = "tabela";

const alertaModal = Swal.mixin({
  buttonsStyling: false,
  customClass: {
    popup: "swal-popup-custom",
    title: "swal-title-custom",
    confirmButton: "btn btn-swal-confirm",
    cancelButton: "btn btn-swal-cancel"
  }
});

const alertaToast = Swal.mixin({
  toast: true,
  position: "top-end",
  showConfirmButton: false,
  timer: 2600,
  timerProgressBar: true,
  customClass: {
    popup: "swal-popup-custom"
  }
});

function obterModal() {
  if (!instanciaModal) {
    instanciaModal = bootstrap.Modal.getOrCreateInstance(
      document.getElementById("candidatoModal")
    );
  }
  return instanciaModal;
}

function limparDigitos(valor) {
  return String(valor || "").replace(/\D/g, "");
}

function escaparHtml(valor) {
  const div = document.createElement("div");
  div.textContent = String(valor || "");
  return div.innerHTML;
}

function obterIniciais(nome) {
  const partes = String(nome || "").trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "CA";
  if (partes.length === 1) return partes[0].substring(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}

function formatarCpf(valor) {
  const digitos = limparDigitos(valor);
  if (digitos.length !== 11) return valor || "";
  return digitos.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
}

function formatarCelular(valor) {
  const digitos = limparDigitos(valor);
  if (digitos.length !== 11) return valor || "";
  return digitos.replace(/^(\d{2})(\d{5})(\d{4})$/, "($1) $2-$3");
}

function formatarDataBr(valor) {
  if (!valor) return "";
  if (valor.includes("/")) return valor;
  const partes = valor.split("T")[0].split("-");
  if (partes.length !== 3) return valor;
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

function formatarDataIso(valor) {
  if (!valor) return "";
  if (valor.includes("/")) {
    const partes = valor.split("/");
    return `${partes[2]}-${partes[1]}-${partes[0]}`;
  }
  return valor.split("T")[0];
}

function calcularIdade(dataIso) {
  const iso = formatarDataIso(dataIso);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    return null;
  }

  const [ano, mes, dia] = iso.split("-").map(Number);
  const nascimento = new Date(ano, mes - 1, dia);
  if (
    nascimento.getFullYear() !== ano ||
    nascimento.getMonth() !== mes - 1 ||
    nascimento.getDate() !== dia ||
    ano < 1900
  ) {
    return null;
  }

  const hoje = new Date();
  let idade = hoje.getFullYear() - ano;
  const diferencaMes = hoje.getMonth() - (mes - 1);
  if (diferencaMes < 0 || (diferencaMes === 0 && hoje.getDate() < dia)) {
    idade--;
  }
  return idade;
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

function validarEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim());
}

function validarIdadeMinima(dataIso) {
  const idade = calcularIdade(dataIso);
  return idade !== null && idade > 16;
}

function atualizarPreviewIdade() {
  const valorData = document.getElementById("nascimento").value;
  const badge = document.getElementById("previewIdade");
  const idade = calcularIdade(valorData);

  if (idade === null || idade < 0) {
    badge.className = "age-pill d-none";
    badge.textContent = "";
    return;
  }

  badge.textContent = `${idade} anos`;
  badge.className =
    idade > 16 ? "age-pill age-valid" : "age-pill age-invalid";
}

async function verificarCpfDuplicado(cpf, idAtual) {
  const cpfLimpo = limparDigitos(cpf);
  const existeNaMemoria = candidatos.some(
    (c) => limparDigitos(c.cpf) === cpfLimpo && String(c.id) !== String(idAtual)
  );
  if (existeNaMemoria) {
    return true;
  }

  try {
    const parametros = new URLSearchParams({ cpf: cpfLimpo });
    if (idAtual) {
      parametros.set("ignorarId", String(idAtual));
    }
    const resposta = await fetch(`${API_URL}/verificar-cpf?${parametros.toString()}`);
    if (resposta.ok) {
      const dados = await resposta.json();
      return Boolean(dados.existe);
    }
  } catch (erro) {
    return existeNaMemoria;
  }

  return false;
}

function removerMarcacoesErro() {
  ["cpf", "nome", "celular", "email", "nascimento"].forEach((campoId) => {
    document.getElementById(campoId).classList.remove("is-invalid");
  });
}

function marcarErroCampo(campoId) {
  const elemento = document.getElementById(campoId);
  if (elemento) {
    elemento.classList.add("is-invalid");
  }
  return campoId;
}

function limparFormulario() {
  document.getElementById("id").value = "";
  document.getElementById("cpf").value = "";
  document.getElementById("nome").value = "";
  document.getElementById("celular").value = "";
  document.getElementById("email").value = "";
  document.getElementById("nascimento").value = "";
  document.getElementById("sexoMasculino").checked = true;
  document.getElementById("sexoFeminino").checked = false;
  document.getElementById("skillHtml").checked = false;
  document.getElementById("skillCss").checked = false;
  document.getElementById("skillJs").checked = false;
  document.getElementById("skillBootstrap").checked = false;
  document.getElementById("tituloModalTexto").textContent = "Novo Candidato";
  atualizarPreviewIdade();
  removerMarcacoesErro();
}

function abrirModal(candidato) {
  limparFormulario();

  if (candidato) {
    document.getElementById("tituloModalTexto").textContent = "Editar Candidato";
    document.getElementById("id").value = candidato.id;
    document.getElementById("cpf").value = formatarCpf(candidato.cpf);
    document.getElementById("nome").value = candidato.nome;
    document.getElementById("celular").value = formatarCelular(candidato.celular);
    document.getElementById("email").value = candidato.email;
    document.getElementById("nascimento").value = formatarDataIso(candidato.nascimento);

    if (candidato.sexo === "Feminino") {
      document.getElementById("sexoFeminino").checked = true;
    } else {
      document.getElementById("sexoMasculino").checked = true;
    }

    document.getElementById("skillHtml").checked = Boolean(candidato.skills?.html);
    document.getElementById("skillCss").checked = Boolean(candidato.skills?.css);
    document.getElementById("skillJs").checked = Boolean(candidato.skills?.js);
    document.getElementById("skillBootstrap").checked = Boolean(candidato.skills?.bootstrap);
    atualizarPreviewIdade();
  }

  obterModal().show();
}

function fecharModal() {
  obterModal().hide();
  limparFormulario();
}

async function validarFormulario(dados, idAtual) {
  removerMarcacoesErro();

  if (!dados.nome.trim()) {
    return { mensagem: "O campo Nome é obrigatório.", campo: marcarErroCampo("nome") };
  }

  if (!validarNomeCompleto(dados.nome)) {
    return {
      mensagem: "Informe o nome completo (no mínimo nome e sobrenome).",
      campo: marcarErroCampo("nome")
    };
  }

  if (!dados.cpf.trim()) {
    return { mensagem: "O campo CPF é obrigatório.", campo: marcarErroCampo("cpf") };
  }

  if (!validarCpf(dados.cpf)) {
    return { mensagem: "Informe um CPF válido.", campo: marcarErroCampo("cpf") };
  }

  const cpfExistente = await verificarCpfDuplicado(dados.cpf, idAtual);
  if (cpfExistente) {
    return {
      mensagem: "Já existe um candidato cadastrado com este CPF.",
      campo: marcarErroCampo("cpf")
    };
  }

  if (!dados.nascimento) {
    return {
      mensagem: "O campo Data de Nascimento é obrigatório.",
      campo: marcarErroCampo("nascimento")
    };
  }

  if (!validarIdadeMinima(dados.nascimento)) {
    return {
      mensagem: "O candidato deve ter mais de 16 anos de idade.",
      campo: marcarErroCampo("nascimento")
    };
  }

  if (!dados.sexo) {
    return { mensagem: "Selecione o sexo do candidato.", campo: null };
  }

  if (!dados.celular.trim()) {
    return { mensagem: "O campo Celular é obrigatório.", campo: marcarErroCampo("celular") };
  }

  if (limparDigitos(dados.celular).length !== 11) {
    return {
      mensagem: "Informe um número de celular completo com DDD.",
      campo: marcarErroCampo("celular")
    };
  }

  if (!dados.email.trim()) {
    return { mensagem: "O campo E-mail é obrigatório.", campo: marcarErroCampo("email") };
  }

  if (!validarEmail(dados.email)) {
    return {
      mensagem: "Informe um endereço de e-mail válido.",
      campo: marcarErroCampo("email")
    };
  }

  const possuiHabilidade =
    dados.skills.html ||
    dados.skills.css ||
    dados.skills.js ||
    dados.skills.bootstrap;

  if (!possuiHabilidade) {
    return {
      mensagem: "O candidato deve ter no mínimo uma habilidade selecionada.",
      campo: null
    };
  }

  return null;
}

async function salvar() {
  const id = document.getElementById("id").value;
  const sexoSelecionado = document.querySelector('input[name="sexo"]:checked');

  const dados = {
    cpf: document.getElementById("cpf").value,
    nome: document.getElementById("nome").value.trim().replace(/\s+/g, " "),
    celular: document.getElementById("celular").value,
    email: document.getElementById("email").value.trim().toLowerCase(),
    nascimento: document.getElementById("nascimento").value,
    sexo: sexoSelecionado ? sexoSelecionado.value : "",
    skills: {
      html: document.getElementById("skillHtml").checked,
      css: document.getElementById("skillCss").checked,
      js: document.getElementById("skillJs").checked,
      bootstrap: document.getElementById("skillBootstrap").checked
    }
  };

  const botaoSalvar = document.getElementById("btnSalvar");
  const conteudoOriginal = botaoSalvar.innerHTML;
  botaoSalvar.disabled = true;
  botaoSalvar.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-2"></i>Validando...';

  const erro = await validarFormulario(dados, id);
  if (erro) {
    botaoSalvar.disabled = false;
    botaoSalvar.innerHTML = conteudoOriginal;
    await alertaModal.fire({
      icon: "warning",
      title: "Revisão necessária",
      text: erro.mensagem,
      confirmButtonText: '<i class="fa-solid fa-check me-2"></i>Corrigir agora',
      didClose: () => {
        if (erro.campo) {
          document.getElementById(erro.campo)?.focus();
        }
      }
    });
    return;
  }

  botaoSalvar.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-2"></i>Salvando...';

  try {
    const url = id ? `${API_URL}/${id}` : API_URL;
    const metodo = id ? "PUT" : "POST";

    const resposta = await fetch(url, {
      method: metodo,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dados)
    });

    const resultado = await resposta.json();
    if (!resposta.ok) {
      if (resposta.status === 409) {
        marcarErroCampo("cpf");
      }
      throw new Error(resultado.erro || "Não foi possível salvar o candidato.");
    }

    fecharModal();
    await carregarCandidatos();

    alertaToast.fire({
      icon: "success",
      title: id ? "Ficha atualizada com sucesso!" : "Candidato registrado no banco!"
    });
  } catch (erroRequisicao) {
    alertaModal.fire({
      icon: "error",
      title: "Falha ao salvar",
      text: erroRequisicao.message || "Falha de comunicação com o servidor.",
      confirmButtonText: '<i class="fa-solid fa-rotate-right me-2"></i>Tentar novamente'
    });
  } finally {
    botaoSalvar.disabled = false;
    botaoSalvar.innerHTML = conteudoOriginal;
  }
}

async function removerCandidato(candidato) {
  const confirmacao = await Swal.fire({
    icon: "warning",
    title: "Excluir registro?",
    html: `Tem certeza que deseja excluir <strong>${escaparHtml(candidato.nome)}</strong><br><span class="text-muted small">CPF: ${escaparHtml(formatarCpf(candidato.cpf))}</span>?`,
    showCancelButton: true,
    buttonsStyling: false,
    customClass: {
      popup: "swal-popup-custom",
      title: "swal-title-custom",
      confirmButton: "btn btn-swal-danger",
      cancelButton: "btn btn-swal-cancel"
    },
    confirmButtonText: '<i class="fa-solid fa-trash-can me-2"></i>Confirmar exclusão',
    cancelButtonText: '<i class="fa-solid fa-xmark me-2"></i>Cancelar'
  });

  if (!confirmacao.isConfirmed) {
    return;
  }

  try {
    const resposta = await fetch(`${API_URL}/${candidato.id}`, {
      method: "DELETE"
    });

    const resultado = await resposta.json();
    if (!resposta.ok) {
      throw new Error(resultado.erro || "Erro ao remover candidato.");
    }

    await carregarCandidatos();

    alertaToast.fire({
      icon: "success",
      title: "Candidato excluído com sucesso!"
    });
  } catch (erroRequisicao) {
    alertaModal.fire({
      icon: "error",
      title: "Erro ao remover",
      text: erroRequisicao.message || "Falha ao remover candidato.",
      confirmButtonText: '<i class="fa-solid fa-check me-2"></i>Fechar'
    });
  }
}

function criarBadgesHabilidades(skills) {
  const container = document.createElement("div");
  container.className = "skills-wrap";

  const definicoes = [
    { chave: "html", nome: "HTML" },
    { chave: "css", nome: "CSS" },
    { chave: "js", nome: "JS" },
    { chave: "bootstrap", nome: "Bootstrap" }
  ];

  for (const item of definicoes) {
    if (skills?.[item.chave]) {
      const span = document.createElement("span");
      span.className = "tech-pill";
      span.textContent = item.nome;
      container.appendChild(span);
    }
  }

  return container;
}

function obterCandidatosFiltrados() {
  const termo = $("#search").val().toLowerCase().trim();

  return candidatos.filter((c) => {
    if (skillFiltroAtivo !== "todas" && !c.skills?.[skillFiltroAtivo]) {
      return false;
    }

    if (!termo) return true;

    const habilidadesTexto = [
      c.skills?.html ? "html" : "",
      c.skills?.css ? "css" : "",
      c.skills?.js ? "js" : "",
      c.skills?.bootstrap ? "bootstrap" : ""
    ].join(" ");

    const textoBusca = [
      c.nome,
      formatarCpf(c.cpf),
      limparDigitos(c.cpf),
      formatarCelular(c.celular),
      limparDigitos(c.celular),
      c.email,
      c.sexo,
      formatarDataBr(c.nascimento),
      habilidadesTexto
    ]
      .join(" ")
      .toLowerCase();

    return textoBusca.includes(termo);
  });
}

function alternarVisualizacao(modo) {
  modoVisualizacao = modo;
  const secaoTabela = document.getElementById("secaoTabela");
  const secaoCards = document.getElementById("secaoCards");
  const btnTabela = document.getElementById("btnVistaTabela");
  const btnCards = document.getElementById("btnVistaCards");

  if (modo === "cards") {
    secaoTabela.classList.add("d-none");
    secaoCards.classList.remove("d-none");
    btnTabela.classList.remove("active");
    btnCards.classList.add("active");
  } else {
    secaoCards.classList.add("d-none");
    secaoTabela.classList.remove("d-none");
    btnCards.classList.remove("active");
    btnTabela.classList.add("active");
  }
}

function listarCandidatos() {
  const termo = $("#search").val();
  const botaoLimpar = document.getElementById("btnLimparBusca");
  if (termo.length > 0) {
    botaoLimpar.classList.remove("d-none");
  } else {
    botaoLimpar.classList.add("d-none");
  }

  const listaFiltrada = obterCandidatosFiltrados();
  const tabela = document.getElementById("table-body");
  const cardsBody = document.getElementById("cards-body");

  tabela.innerHTML = "";
  cardsBody.innerHTML = "";

  if (listaFiltrada.length === 0) {
    const mensagemVazia =
      candidatos.length === 0
        ? "Nenhum candidato cadastrado até o momento."
        : "Nenhum candidato corresponde aos filtros aplicados.";

    const linhaVazia = document.createElement("tr");
    const colunaVazia = document.createElement("td");
    colunaVazia.colSpan = 7;
    colunaVazia.className = "text-center text-muted py-5";
    colunaVazia.innerHTML = `<i class="fa-solid fa-folder-open d-block fs-2 mb-2 opacity-50"></i>${mensagemVazia}`;
    linhaVazia.appendChild(colunaVazia);
    tabela.appendChild(linhaVazia);

    const cardVazio = document.createElement("div");
    cardVazio.className = "col-12 text-center text-muted py-5";
    cardVazio.innerHTML = `<i class="fa-solid fa-folder-open d-block fs-2 mb-2 opacity-50"></i>${mensagemVazia}`;
    cardsBody.appendChild(cardVazio);
    return;
  }

  for (const candidato of listaFiltrada) {
    const idade = calcularIdade(candidato.nascimento);
    const textoIdade = idade !== null ? `${idade} anos` : "";

    const linha = document.createElement("tr");
    linha.className = "linha-candidato";

    const tdCandidato = document.createElement("td");
    tdCandidato.innerHTML = `
      <div class="candidate-profile">
        <div class="avatar-circle">${escaparHtml(obterIniciais(candidato.nome))}</div>
        <div>
          <div class="candidate-name">${escaparHtml(candidato.nome)}</div>
          <div class="candidate-age-sub">${escaparHtml(textoIdade)}</div>
        </div>
      </div>
    `;

    const tdCpf = document.createElement("td");
    tdCpf.innerHTML = `<span class="cpf-mono">${escaparHtml(formatarCpf(candidato.cpf))}</span>`;

    const tdContato = document.createElement("td");
    tdContato.innerHTML = `
      <div class="contact-stack">
        <span class="contact-phone">${escaparHtml(formatarCelular(candidato.celular))}</span>
        <span class="contact-mail">${escaparHtml(candidato.email)}</span>
      </div>
    `;

    const tdSexo = document.createElement("td");
    tdSexo.textContent = candidato.sexo;

    const tdNascimento = document.createElement("td");
    tdNascimento.textContent = formatarDataBr(candidato.nascimento);

    const tdSkills = document.createElement("td");
    tdSkills.appendChild(criarBadgesHabilidades(candidato.skills));

    const tdAcoes = document.createElement("td");
    tdAcoes.className = "text-end";

    const grupoAcoes = document.createElement("div");
    grupoAcoes.className = "action-group";

    const btnEditar = document.createElement("button");
    btnEditar.type = "button";
    btnEditar.className = "btn-icon-action btn-icon-edit";
    btnEditar.title = "Editar candidato";
    btnEditar.innerHTML = '<i class="fa-solid fa-pen"></i>';
    btnEditar.onclick = () => abrirModal(candidato);

    const btnRemover = document.createElement("button");
    btnRemover.type = "button";
    btnRemover.className = "btn-icon-action btn-icon-remove";
    btnRemover.title = "Excluir candidato";
    btnRemover.innerHTML = '<i class="fa-solid fa-trash-can"></i>';
    btnRemover.onclick = () => removerCandidato(candidato);

    grupoAcoes.appendChild(btnEditar);
    grupoAcoes.appendChild(btnRemover);
    tdAcoes.appendChild(grupoAcoes);

    linha.appendChild(tdCandidato);
    linha.appendChild(tdCpf);
    linha.appendChild(tdContato);
    linha.appendChild(tdSexo);
    linha.appendChild(tdNascimento);
    linha.appendChild(tdSkills);
    linha.appendChild(tdAcoes);
    tabela.appendChild(linha);

    const colCard = document.createElement("div");
    colCard.className = "col-12 col-md-6 col-xl-4";

    const cardItem = document.createElement("div");
    cardItem.className = "candidate-card-item";

    const topoCard = document.createElement("div");
    topoCard.innerHTML = `
      <div class="d-flex align-items-start justify-content-between gap-2 mb-3">
        <div class="candidate-profile">
          <div class="avatar-circle">${escaparHtml(obterIniciais(candidato.nome))}</div>
          <div>
            <div class="candidate-name">${escaparHtml(candidato.nome)}</div>
            <span class="cpf-mono d-inline-block mt-1">${escaparHtml(formatarCpf(candidato.cpf))}</span>
          </div>
        </div>
        <span class="gender-tag">${escaparHtml(candidato.sexo)}</span>
      </div>
      <div class="small text-secondary mb-2">
        <div>${escaparHtml(formatarCelular(candidato.celular))}</div>
        <div>${escaparHtml(candidato.email)}</div>
        <div>${escaparHtml(formatarDataBr(candidato.nascimento))} (${escaparHtml(textoIdade)})</div>
      </div>
    `;

    const rodapeCard = document.createElement("div");
    rodapeCard.className = "pt-3 mt-2 border-top d-flex align-items-center justify-content-between gap-2";
    rodapeCard.appendChild(criarBadgesHabilidades(candidato.skills));

    const acoesCard = document.createElement("div");
    acoesCard.className = "action-group flex-shrink-0";

    const btnEditarCard = document.createElement("button");
    btnEditarCard.type = "button";
    btnEditarCard.className = "btn-icon-action btn-icon-edit";
    btnEditarCard.title = "Editar candidato";
    btnEditarCard.innerHTML = '<i class="fa-solid fa-pen"></i>';
    btnEditarCard.onclick = () => abrirModal(candidato);

    const btnRemoverCard = document.createElement("button");
    btnRemoverCard.type = "button";
    btnRemoverCard.className = "btn-icon-action btn-icon-remove";
    btnRemoverCard.title = "Excluir candidato";
    btnRemoverCard.innerHTML = '<i class="fa-solid fa-trash-can"></i>';
    btnRemoverCard.onclick = () => removerCandidato(candidato);

    acoesCard.appendChild(btnEditarCard);
    acoesCard.appendChild(btnRemoverCard);
    rodapeCard.appendChild(acoesCard);

    cardItem.appendChild(topoCard);
    cardItem.appendChild(rodapeCard);
    colCard.appendChild(cardItem);
    cardsBody.appendChild(colCard);
  }
}

function exportarCsv() {
  if (candidatos.length === 0) {
    alertaToast.fire({
      icon: "info",
      title: "Não há candidatos para exportar."
    });
    return;
  }

  const cabecalho = ["CPF", "Nome", "Celular", "E-mail", "Sexo", "Data Nascimento", "Habilidades"];
  const linhas = candidatos.map((c) => {
    const skills = [];
    if (c.skills?.html) skills.push("HTML");
    if (c.skills?.css) skills.push("CSS");
    if (c.skills?.js) skills.push("JS");
    if (c.skills?.bootstrap) skills.push("Bootstrap");

    return [
      formatarCpf(c.cpf),
      c.nome,
      formatarCelular(c.celular),
      c.email,
      c.sexo,
      formatarDataBr(c.nascimento),
      skills.join(" | ")
    ]
      .map((campo) => `"${String(campo || "").replace(/"/g, '""')}"`)
      .join(";");
  });

  const conteudoCsv = "\uFEFF" + [cabecalho.join(";"), ...linhas].join("\n");
  const blob = new Blob([conteudoCsv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "candidatos.csv";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  alertaToast.fire({
    icon: "success",
    title: "Arquivo CSV exportado!"
  });
}

async function carregarCandidatos() {
  try {
    const resposta = await fetch(API_URL);
    if (!resposta.ok) {
      throw new Error("Erro ao carregar lista de candidatos.");
    }
    candidatos = await resposta.json();
    listarCandidatos();
  } catch (erro) {
    listarCandidatos();
    alertaModal.fire({
      icon: "error",
      title: "Servidor indisponível",
      text: "Não foi possível conectar à API com o banco Neon PostgreSQL.",
      confirmButtonText: '<i class="fa-solid fa-rotate-right me-2"></i>Tentar novamente'
    });
  }
}

$(document).ready(function () {
  $("#cpf").mask("000.000.000-00");
  $("#celular").mask("(00) 00000-0000");

  $("#search").on("input", listarCandidatos);

  $("#btnLimparBusca").on("click", function () {
    $("#search").val("");
    listarCandidatos();
    $("#search").focus();
  });

  $(".filter-chip").on("click", function () {
    $(".filter-chip").removeClass("active");
    $(this).addClass("active");
    skillFiltroAtivo = $(this).data("skill");
    listarCandidatos();
  });

  $("#nascimento").on("input change", atualizarPreviewIdade);

  $("#cpf").on("blur", async function () {
    const valorCpf = this.value;
    const idAtual = document.getElementById("id").value;
    if (validarCpf(valorCpf)) {
      const duplicado = await verificarCpfDuplicado(valorCpf, idAtual);
      if (duplicado) {
        this.classList.add("is-invalid");
      }
    }
  });

  $("#cpf, #nome, #celular, #email, #nascimento").on("input change", function () {
    this.classList.remove("is-invalid");
  });

  document
    .getElementById("candidatoModal")
    .addEventListener("hidden.bs.modal", limparFormulario);

  carregarCandidatos();
});
