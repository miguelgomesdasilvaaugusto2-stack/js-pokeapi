const API = 'https://pokeapi.co/api/v2';
const PAGE_SIZE = 24;

const listingView = document.querySelector('#listing-view');
const detailView = document.querySelector('#detail-view');
const grid = document.querySelector('#pokemon-grid');
const searchInput = document.querySelector('#search-input');
const typeFilter = document.querySelector('#type-filter');
const resultCount = document.querySelector('#result-count');
const pagination = document.querySelector('#pagination');
const detailContent = document.querySelector('#detail-content');

const typeColors = {
  normal: '#a8a77a', fire: '#ee8130', water: '#6390f0', electric: '#f7d02c',
  grass: '#7ac74c', ice: '#96d9d6', fighting: '#c22e28', poison: '#a33ea1',
  ground: '#e2bf65', flying: '#a98ff3', psychic: '#f95587', bug: '#a6b91a',
  rock: '#b6a136', ghost: '#735797', dragon: '#6f35fc', dark: '#705746',
  steel: '#b7b7ce', fairy: '#d685ad'
};
const typeLabels = {
  normal:'Normal', fire:'Fogo', water:'Água', electric:'Elétrico', grass:'Planta',
  ice:'Gelo', fighting:'Lutador', poison:'Veneno', ground:'Terra', flying:'Voador',
  psychic:'Psíquico', bug:'Inseto', rock:'Pedra', ghost:'Fantasma', dragon:'Dragão',
  dark:'Sombrio', steel:'Aço', fairy:'Fada'
};
const statLabels = {
  hp:'HP', attack:'Ataque', defense:'Defesa', 'special-attack':'Atq. especial',
  'special-defense':'Def. especial', speed:'Velocidade'
};

let allPokemon = [];
let currentPage = 1;
let selectedType = '';
let searchTerm = '';
let listLoaded = false;
const pokemonCache = new Map();
const moveCache = new Map();

async function api(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`A API respondeu com ${response.status}`);
  return response.json();
}
function titleCase(value='') {
  return value.split('-').map(part => part ? part[0].toUpperCase() + part.slice(1) : '').join(' ');
}
function pokemonIdFromUrl(url) {
  return Number(url.match(/\/pokemon\/(\d+)\/?$/)?.[1] || 0);
}
function artwork(pokemon) {
  return pokemon.sprites?.other?.['official-artwork']?.front_default
    || pokemon.sprites?.other?.home?.front_default
    || pokemon.sprites?.front_default || '';
}
function primaryColor(pokemon) {
  return typeColors[pokemon.types?.[0]?.type?.name] || '#a8a8a8';
}
function typePills(types=[]) {
  return types.map(item => {
    const name = item.type?.name || item.name || item;
    return `<span class="type-pill" style="background:${typeColors[name] || '#eee'}20;color:${typeColors[name] || '#626b77'}">${typeLabels[name] || titleCase(name)}</span>`;
  }).join('');
}
function showError(container, message) {
  container.innerHTML = `<div class="empty-state"><strong>Não foi possível carregar os dados.</strong><span>${message}</span><button class="page-button" onclick="location.reload()">Tentar novamente</button></div>`;
}
async function loadPokemon(id) {
  if (!pokemonCache.has(id)) {
    pokemonCache.set(id, api(`${API}/pokemon/${id}/`));
  }
  try { return await pokemonCache.get(id); }
  catch (error) { pokemonCache.delete(id); throw error; }
}
async function loadCatalog() {
  if (listLoaded) return;
  try {
    const data = await api(`${API}/pokemon?limit=2000&offset=0`);
    allPokemon = data.results.map(item => ({ name: item.name, id: pokemonIdFromUrl(item.url) })).filter(item => item.id);
    listLoaded = true;
    const types = await api(`${API}/type?limit=30`);
    types.results.filter(item => !['unknown', 'shadow'].includes(item.name)).forEach(item => {
      const option = document.createElement('option');
      option.value = item.name;
      option.textContent = typeLabels[item.name] || titleCase(item.name);
      typeFilter.append(option);
    });
  } catch (error) {
    showError(grid, 'Confira sua conexão e tente novamente.');
    console.error(error);
  }
}
async function mapWithConcurrency(items, limit, callback) {
  const output = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      try { output[index] = await callback(items[index]); }
      catch (error) { output[index] = null; }
    }
  });
  await Promise.all(workers);
  return output;
}
function getFilteredPokemon() {
  const normalized = searchTerm.trim().toLocaleLowerCase('pt-BR').replace(/^#/, '');
  return allPokemon.filter(item => {
    const matchesSearch = !normalized || item.name.includes(normalized) || String(item.id).includes(normalized);
    return matchesSearch;
  });
}
async function renderCatalog() {
  grid.innerHTML = '<div class="loading-state"><span class="loader"></span><p>Carregando Pokémon...</p></div>';
  pagination.innerHTML = '';
  await loadCatalog();
  if (!listLoaded) return;

  let filtered = getFilteredPokemon();
  if (selectedType) {
    const typeData = await api(`${API}/type/${selectedType}`).catch(() => null);
    const ids = new Set((typeData?.pokemon || []).map(item => pokemonIdFromUrl(item.pokemon.url)));
    filtered = filtered.filter(item => ids.has(item.id));
  }
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  currentPage = Math.min(currentPage, totalPages);
  const start = (currentPage - 1) * PAGE_SIZE;
  const pageItems = filtered.slice(start, start + PAGE_SIZE);
  resultCount.textContent = `${filtered.length.toLocaleString('pt-BR')} ${filtered.length === 1 ? 'resultado' : 'resultados'}`;

  if (!pageItems.length) {
    grid.innerHTML = '<div class="empty-state"><strong>Nenhum Pokémon encontrado.</strong><span>Tente outro nome, número ou tipo.</span></div>';
    renderPagination(totalPages);
    return;
  }
  const details = await mapWithConcurrency(pageItems, 8, item => loadPokemon(item.id));
  grid.innerHTML = details.map((pokemon, index) => {
    if (!pokemon) return '';
    const color = primaryColor(pokemon);
    return `<button class="pokemon-card" style="--accent:${color}" data-pokemon="${pokemon.name}" aria-label="Ver detalhes de ${pokemon.name}">
      <span class="card-top"><span class="pokemon-number">Nº ${String(pokemon.id).padStart(4,'0')}</span><span class="card-arrow">↗</span></span>
      <span class="pokemon-art">${artwork(pokemon) ? `<img src="${artwork(pokemon)}" alt="${pokemon.name}" loading="lazy">` : ''}</span>
      <span class="card-name">${titleCase(pokemon.name)}</span>
      <span class="type-list">${typePills(pokemon.types)}</span>
    </button>`;
  }).join('');
  renderPagination(totalPages);
}
function renderPagination(totalPages) {
  pagination.innerHTML = '';
  if (totalPages <= 1) return;
  const addButton = (label, page, disabled=false, active=false) => {
    const button = document.createElement('button');
    button.className = `page-button${active ? ' active' : ''}`;
    button.textContent = label;
    button.disabled = disabled;
    button.addEventListener('click', () => {
      currentPage = page;
      renderCatalog();
      document.querySelector('.catalog-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    pagination.append(button);
  };
  addButton('←', currentPage - 1, currentPage === 1);
  const pages = new Set([1, totalPages, currentPage - 1, currentPage, currentPage + 1]);
  let previous = 0;
  [...pages].filter(n => n >= 1 && n <= totalPages).sort((a,b) => a-b).forEach(n => {
    if (previous && n - previous > 1) {
      const dots = document.createElement('span'); dots.textContent = '…'; dots.style.color = '#9aa1ab'; pagination.append(dots);
    }
    addButton(String(n), n, false, n === currentPage);
    previous = n;
  });
  addButton('→', currentPage + 1, currentPage === totalPages);
}
function detailStat(stat) {
  const value = stat.base_stat;
  return `<div class="stat-row"><span class="stat-name">${statLabels[stat.stat.name] || titleCase(stat.stat.name)}</span><span class="stat-value">${value}</span><div class="stat-track"><div class="stat-fill" style="width:${Math.min(100, value/255*100)}%"></div></div></div>`;
}
function getDescription(species) {
  const entries = species?.flavor_text_entries || [];
  const preferred = entries.find(entry => entry.language.name === 'pt-br') || entries.find(entry => entry.language.name === 'en');
  return preferred ? preferred.flavor_text.replace(/[\n\f\r]/g, ' ').replace(/\s+/g, ' ') : 'Uma descrição ainda não está disponível para esta espécie.';
}
function getSpriteList(sprites) {
  const candidates = [
    ['Padrão', sprites.front_default], ['Shiny', sprites.front_shiny],
    ['Costas', sprites.back_default], ['Costas shiny', sprites.back_shiny],
    ['Fêmea', sprites.front_female], ['Costas fêmea', sprites.back_female]
  ].filter(item => item[1]);
  return candidates.map(([label, src]) => `<div class="sprite-item"><img src="${src}" alt="${label}" title="${label}" loading="lazy"></div>`).join('');
}
async function loadEvolution(species) {
  if (!species?.evolution_chain?.url) return '';
  try {
    const chainData = await api(species.evolution_chain.url);
    const chain = [];
    let current = chainData.chain;
    while (current) {
      const id = pokemonIdFromUrl(current.species.url.replace('/pokemon-species/', '/pokemon/'));
      // Species URLs use a different path; resolve the numeric ID directly.
      const speciesId = Number(current.species.url.match(/\/pokemon-species\/(\d+)\/?$/)?.[1] || 0);
      chain.push({ name: current.species.name, id: speciesId });
      current = current.evolves_to?.[0];
    }
    const resolved = await mapWithConcurrency(chain, 4, item => loadPokemon(item.id));
    return `<div class="evolution-row">${resolved.map((pokemon, index) => `${index ? '<span class="evolution-arrow">→</span>' : ''}<div class="evolution-item">${pokemon && artwork(pokemon) ? `<img src="${artwork(pokemon)}" alt="${itemName(chain[index].name)}">` : ''}<span>${titleCase(chain[index].name)}</span></div>`).join('')}</div>`;
  } catch { return '<p class="panel-subtitle">Cadeia evolutiva indisponível no momento.</p>'; }
}
function itemName(name) { return titleCase(name); }
async function renderDetail(nameOrId) {
  listingView.hidden = true;
  detailView.hidden = false;
  detailContent.innerHTML = '<div class="loading-state"><span class="loader"></span><p>Buscando informações do Pokémon...</p></div>';
  window.scrollTo({ top: 0, behavior: 'instant' });
  try {
    const pokemon = await loadPokemon(nameOrId);
    const species = await api(pokemon.species.url).catch(() => null);
    const color = primaryColor(pokemon);
    const moves = pokemon.moves || [];
    const abilities = pokemon.abilities || [];
    const evolutionHTML = await loadEvolution(species);
    const cry = pokemon.cries?.latest || pokemon.cries?.legacy || '';
    detailContent.innerHTML = `
      <section class="detail-hero" style="--accent:${color}">
        <div>
          <p class="detail-kicker">POKÉMON Nº ${String(pokemon.id).padStart(4,'0')}</p>
          <h1 class="detail-title">${titleCase(pokemon.name)}</h1>
          <div class="detail-types">${typePills(pokemon.types)}</div>
          <div class="detail-facts">
            <div><span class="fact-label">Altura</span><span class="fact-value">${(pokemon.height/10).toFixed(1).replace('.',',')} m</span></div>
            <div><span class="fact-label">Peso</span><span class="fact-value">${(pokemon.weight/10).toFixed(1).replace('.',',')} kg</span></div>
            <div><span class="fact-label">EXP. base</span><span class="fact-value">${pokemon.base_experience ?? '—'}</span></div>
          </div>
        </div>
        <div class="detail-art">${artwork(pokemon) ? `<img src="${artwork(pokemon)}" alt="${pokemon.name}">` : ''}</div>
      </section>

      <div class="detail-columns">
        <section class="info-panel">
          <h2 class="panel-heading">Sobre</h2>
          <p class="panel-subtitle">${getDescription(species)}</p>
          <div class="chip-list">
            <span class="info-chip">Ordem: ${pokemon.order}</span>
            <span class="info-chip">${pokemon.is_default ? 'Forma padrão' : 'Forma alternativa'}</span>
            ${species?.generation?.name ? `<span class="info-chip">${titleCase(species.generation.name)}</span>` : ''}
          </div>
        </section>
        <section class="info-panel">
          <h2 class="panel-heading">Som do Pokémon</h2>
          <p class="panel-subtitle">Ouça o cry disponibilizado pela PokéAPI.</p>
          <div class="audio-row">
            <button class="audio-button" id="cry-button" type="button" ${cry ? '' : 'disabled'} aria-label="Reproduzir som">▶</button>
            <span class="audio-caption">${cry ? 'Reproduzir som' : 'Som não disponível'}</span>
            ${cry ? `<audio id="pokemon-cry" preload="none" src="${cry}"></audio>` : ''}
          </div>
        </section>
        <section class="info-panel">
          <h2 class="panel-heading">Atributos base</h2>
          ${pokemon.stats.map(detailStat).join('')}
        </section>
        <section class="info-panel">
          <h2 class="panel-heading">Habilidades</h2>
          <p class="panel-subtitle">Habilidades possíveis para este Pokémon.</p>
          <div class="chip-list">${abilities.map(item => `<span class="info-chip">${titleCase(item.ability.name)}${item.is_hidden ? ' · oculta' : ''}</span>`).join('')}</div>
        </section>
        <section class="info-panel full">
          <h2 class="panel-heading">Ataques e movimentos <span style="color:#9aa1ab;font-size:11px;font-weight:500">(${moves.length})</span></h2>
          <p class="panel-subtitle">Selecione um movimento para consultar seus dados, como potência, precisão e categoria. A lista completa vem dos movimentos associados a este Pokémon.</p>
          <div class="move-list">${moves.map(item => `<button class="move-button" type="button" data-move="${item.move.name}">${titleCase(item.move.name)}</button>`).join('')}</div>
          <div id="move-detail" aria-live="polite"></div>
        </section>
        <section class="info-panel">
          <h2 class="panel-heading">Sprites</h2>
          <p class="panel-subtitle">Outras imagens disponíveis para este Pokémon.</p>
          <div class="sprite-gallery">${getSpriteList(pokemon.sprites)}</div>
        </section>
        <section class="info-panel">
          <h2 class="panel-heading">Cadeia evolutiva</h2>
          <p class="panel-subtitle">Evoluções cadastradas para esta espécie.</p>
          ${evolutionHTML || '<p class="panel-subtitle">Informação não disponível.</p>'}
        </section>
        <section class="info-panel full">
          <h2 class="panel-heading">Outras informações</h2>
          <div class="chip-list">
            <span class="info-chip">ID: ${pokemon.id}</span>
            <span class="info-chip">Espécie: ${titleCase(pokemon.species.name)}</span>
            <span class="info-chip">Experiência base: ${pokemon.base_experience ?? 'Não informada'}</span>
            <span class="info-chip">Formas: ${pokemon.forms.length}</span>
            <span class="info-chip">Jogos: ${pokemon.game_indices.length}</span>
            <span class="info-chip">Itens encontrados: ${pokemon.held_items.length}</span>
          </div>
        </section>
      </div>`;

    const cryButton = document.querySelector('#cry-button');
    if (cryButton) cryButton.addEventListener('click', () => {
      const audio = document.querySelector('#pokemon-cry');
      if (audio) { audio.currentTime = 0; audio.play().catch(() => {}); }
    });
    detailContent.querySelectorAll('[data-move]').forEach(button => {
      button.addEventListener('click', () => showMove(button.dataset.move));
    });
  } catch (error) {
    console.error(error);
    detailContent.innerHTML = '<div class="empty-state"><strong>Pokémon não encontrado.</strong><span>Verifique o endereço ou volte para a listagem.</span></div>';
  }
}
async function showMove(name) {
  const target = document.querySelector('#move-detail');
  target.innerHTML = '<div class="move-detail">Carregando informações do movimento...</div>';
  try {
    if (!moveCache.has(name)) moveCache.set(name, api(`${API}/move/${name}`));
    const move = await moveCache.get(name);
    const effect = move.effect_entries?.find(item => item.language.name === 'pt-br') || move.effect_entries?.find(item => item.language.name === 'en');
    target.innerHTML = `<div class="move-detail"><strong>${titleCase(move.name)}</strong><br>
      Tipo: ${typeLabels[move.type.name] || titleCase(move.type.name)} ·
      Categoria: ${titleCase(move.damage_class.name)} ·
      Potência: ${move.power ?? '—'} · Precisão: ${move.accuracy ?? '—'} · PP: ${move.pp ?? '—'}<br>
      ${effect?.short_effect || effect?.effect || 'Descrição não disponível.'}</div>`;
  } catch {
    target.innerHTML = '<div class="move-detail">Não foi possível carregar os detalhes deste movimento.</div>';
  }
}
function openPokemon(name) {
  history.pushState({ pokemon: name }, '', `?pokemon=${encodeURIComponent(name)}`);
  renderDetail(name);
}
function showListing() {
  detailView.hidden = true;
  listingView.hidden = false;
  history.pushState({}, '', location.pathname);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
grid.addEventListener('click', event => {
  const card = event.target.closest('[data-pokemon]');
  if (card) openPokemon(card.dataset.pokemon);
});
document.querySelector('#back-button').addEventListener('click', showListing);
searchInput.addEventListener('input', event => {
  searchTerm = event.target.value;
  currentPage = 1;
  renderCatalog();
});
typeFilter.addEventListener('change', event => {
  selectedType = event.target.value;
  currentPage = 1;
  renderCatalog();
});
window.addEventListener('popstate', () => {
  const pokemon = new URLSearchParams(location.search).get('pokemon');
  if (pokemon) renderDetail(pokemon);
  else { detailView.hidden = true; listingView.hidden = false; }
});

(async function init() {
  const pokemon = new URLSearchParams(location.search).get('pokemon');
  if (pokemon) renderDetail(pokemon);
  else renderCatalog();
})();
