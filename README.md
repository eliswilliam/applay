# Gestão de Candidatos — Teste Applay

Aplicação web full-stack para cadastro, consulta, filtragem, edição, exclusão e exportação de candidatos, integrada ao **PostgreSQL (Neon)** e hospedada no **Microsoft Azure**.

## Demonstração Online

Acesse a aplicação em produção diretamente pelo navegador (sem necessidade de configuração local):

- **URL de Produção:** https://applay-eliswilliam.azurewebsites.net

---

## Funcionalidades Implementadas

### Requisitos Principais
- **Layout moderno e responsivo** construído com **Bootstrap 5.3** e identidade visual própria.
- **Máscaras de entrada** nos campos **CPF** (`000.000.000-00`) e **Celular** (`(00) 00000-0000`) com **jQuery Mask Plugin**.
- **Habilidades técnicas** incluindo o checkbox para **Bootstrap** (`HTML`, `CSS`, `JS` e `Bootstrap`).
- **Validações completas via JavaScript e API**:
  - Todos os campos são obrigatórios.
  - Validação algorítmica de **CPF válido** e verificação de **CPF único** em tempo real no banco de dados.
  - Verificação de **nome completo** (mínimo nome e sobrenome).
  - Verificação de idade (**mais de 16 anos**).
  - Validação de formato de e-mail e celular com DDD.
  - Exigência de **no mínimo uma habilidade** selecionada.
- **Persistência de dados real** em banco relacional **PostgreSQL (Neon)** com criação automática da tabela.
- **Remoção de candidatos** ajustada com confirmação e exclusão direta no banco de dados.

### Diferenciais e Extras
- **Ícones nos botões** utilizando **Font Awesome 6**.
- **Alertas e confirmações customizadas** com **SweetAlert2** (modais e toasts).
- **Estilos próprios** em `src/styles.css`.
- **Alternância de visualização** entre **Tabela** e **Cards**.
- **Filtros rápidos por tecnologia** combinados com busca em tempo real.
- **Preview automático da idade** ao informar a data de nascimento.
- **Exportação da lista para CSV** com um clique.
- **Deploy contínuo (CI/CD)** via **GitHub Actions** integrado ao **Azure App Service**.

---

## Tecnologias Utilizadas

- **Front-end:** HTML5, CSS3, JavaScript (ES6+), Bootstrap 5.3, jQuery 3.7, jQuery Mask Plugin, Font Awesome 6, SweetAlert2
- **Back-end:** Node.js, Express, `pg` (`node-postgres`), `dotenv`, `cors`
- **Banco de Dados:** PostgreSQL (Neon Serverless Postgres)
- **Infraestrutura & CI/CD:** Azure Web App (Linux) + GitHub Actions

---

## Como Rodar Localmente

### Pré-requisitos
- [Node.js](https://nodejs.org/) (versão 18 ou superior)
- Uma instância PostgreSQL (ex.: [Neon](https://neon.tech/) ou PostgreSQL local)

### Passo a passo

1. **Clone o repositório:**
   ```bash
   git clone https://github.com/eliswilliam/applay.git
   cd applay
   ```

2. **Instale as dependências:**
   ```bash
   npm install
   ```

3. **Configure as variáveis de ambiente:**
   Crie um arquivo `.env` na raiz do projeto com base no arquivo `.env.example`:
   ```bash
   cp .env.example .env
   ```
   Preencha a variável `DATABASE_URL` no arquivo `.env` com a sua connection string do PostgreSQL:
   ```env
   DATABASE_URL=postgresql://usuario:senha@seu-host-postgres/neondb?sslmode=require
   PORT=3000
   ```

4. **Inicie o servidor:**
   ```bash
   npm start
   ```
   *(A tabela `candidatos` é criada automaticamente na primeira execução.)*

5. **Acesse no navegador:**
   ```text
   http://localhost:3000
   ```
