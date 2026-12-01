import { useCallback, useEffect, useMemo, useState } from 'react'
import './App.css'

const API_ROOT = '/api'

async function request(path, options = {}) {
  const response = await fetch(`${API_ROOT}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  })

  if (response.status === 204) return null

  const body = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(body?.error || body?.message || `HTTP ${response.status}: Anfrage fehlgeschlagen`)
  }
  return body?.data ?? body
}

const emptyRecipe = () => ({
  title: '', minuten: '', portionen: '', bewertung: '', anleitung: '',
  zutaten: [{ name: '', menge: '' }],
})

function Field({ label, hint, children }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
}

function App() {
  const [section, setSection] = useState('recipes')
  const [books, setBooks] = useState([])
  const [recipes, setRecipes] = useState([])
  const [selectedRecipe, setSelectedRecipe] = useState(null)
  const [bookForm, setBookForm] = useState({ title: '', author: '', release_date: '' })
  const [recipeForm, setRecipeForm] = useState(emptyRecipe)
  const [editingRecipeId, setEditingRecipeId] = useState(null)
  const [bookQuery, setBookQuery] = useState('')
  const [lookupId, setLookupId] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)
  const [lastResponse, setLastResponse] = useState(null)

  const flash = (kind, message, result = null) => {
    setNotice({ kind, message })
    if (result !== null) setLastResponse(result)
  }

  const loadBooks = useCallback(async () => {
    const data = await request('/books')
    setBooks(Array.isArray(data) ? data : [])
    return data
  }, [])

  const loadRecipes = useCallback(async () => {
    const data = await request('/recipes')
    setRecipes(Array.isArray(data) ? data : [])
    return data
  }, [])

  useEffect(() => {
    let active = true
    setBusy(true)
    const load = section === 'books' ? loadBooks : loadRecipes
    load()
      .then((data) => { if (active) setLastResponse(data) })
      .catch((error) => { if (active) setNotice({ kind: 'error', message: error.message }) })
      .finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [section, loadBooks, loadRecipes])

  const recipeCount = recipes.length
  const bookCount = books.length
  const currentTitle = section === 'books' ? 'Bücher' : 'Rezepte'
  const visibleBooks = useMemo(() => books, [books])

  async function runAction(work, successMessage) {
    setBusy(true)
    setNotice(null)
    try {
      const result = await work()
      flash('success', successMessage, result)
      return result
    } catch (error) {
      flash('error', error.message)
      return null
    } finally {
      setBusy(false)
    }
  }

  async function searchBooks(event) {
    event.preventDefault()
    if (!bookQuery.trim()) return flash('error', 'Gib einen Suchbegriff ein.')
    const result = await runAction(() => request(`/books/search?query=${encodeURIComponent(bookQuery.trim())}`), 'Buchsuche abgeschlossen.')
    if (result) setBooks(result)
  }

  async function findBook(event) {
    event.preventDefault()
    if (!lookupId.trim()) return flash('error', 'Gib eine Buch-ID ein.')
    const result = await runAction(() => request(`/books/${encodeURIComponent(lookupId.trim())}`), 'Buch geladen.')
    if (result) setLastResponse(result)
  }

  async function createBook(event) {
    event.preventDefault()
    const payload = { title: bookForm.title, author: bookForm.author }
    if (bookForm.release_date) payload.release_date = bookForm.release_date
    const result = await runAction(() => request('/books', { method: 'POST', body: JSON.stringify(payload) }), 'Buch wurde angelegt.')
    if (result) {
      setBookForm({ title: '', author: '', release_date: '' })
      await loadBooks().catch(() => {})
    }
  }

  async function loadRecipe(id) {
    const result = await request(`/recipes/${id}`)
    const recipe = result?.data ?? result
    setSelectedRecipe(recipe)
    setRecipeForm({
      title: recipe.title ?? '', minuten: String(recipe.minuten ?? ''),
      portionen: String(recipe.portionen ?? ''), bewertung: String(recipe.bewertung ?? ''),
      anleitung: recipe.anleitung ?? '',
      zutaten: recipe.zutaten?.length ? recipe.zutaten.map((item) => ({ ...item })) : [{ name: '', menge: '' }],
    })
    setEditingRecipeId(recipe.id)
    return recipe
  }

  async function selectRecipe(id) {
    await runAction(() => loadRecipe(id), 'Rezeptdetails geladen.')
  }

  function changeIngredient(index, key, value) {
    setRecipeForm((current) => ({
      ...current,
      zutaten: current.zutaten.map((item, i) => i === index ? { ...item, [key]: value } : item),
    }))
  }

  function addIngredient() {
    setRecipeForm((current) => ({ ...current, zutaten: [...current.zutaten, { name: '', menge: '' }] }))
  }

  function removeIngredient(index) {
    setRecipeForm((current) => ({
      ...current,
      zutaten: current.zutaten.length === 1 ? [{ name: '', menge: '' }] : current.zutaten.filter((_, i) => i !== index),
    }))
  }

  async function saveRecipe(event) {
    event.preventDefault()
    const payload = {
      title: recipeForm.title,
      minuten: Number(recipeForm.minuten),
      portionen: Number(recipeForm.portionen),
      bewertung: Number(recipeForm.bewertung),
      anleitung: recipeForm.anleitung,
    }
    if (!editingRecipeId) {
      payload.zutaten = recipeForm.zutaten.filter((item) => item.name.trim() && item.menge.trim())
    }
    const result = await runAction(() => request(
      editingRecipeId ? `/recipes/${editingRecipeId}` : '/recipes',
      { method: editingRecipeId ? 'PUT' : 'POST', body: JSON.stringify(payload) },
    ), editingRecipeId ? 'Rezept wurde aktualisiert.' : 'Rezept wurde angelegt.')
    if (result) {
      const recipeId = editingRecipeId || result.id || result.data?.id
      await loadRecipes().catch(() => {})
      if (recipeId) await loadRecipe(recipeId).catch(() => {})
    }
  }

  async function deleteRecipe(id) {
    if (!apiKey.trim()) return flash('error', 'Für das Löschen wird dein API-Key benötigt.')
    if (!window.confirm(`Rezept #${id} wirklich löschen?`)) return
    setBusy(true)
    setNotice(null)
    try {
      await request(`/recipes/${id}`, { method: 'DELETE', headers: { apikey: apiKey.trim() } })
      flash('success', `Rezept #${id} wurde gelöscht.`)
      setSelectedRecipe(null)
      setEditingRecipeId(null)
      setRecipeForm(emptyRecipe())
      await loadRecipes().catch(() => {})
    } catch (error) {
      flash('error', error.message)
    } finally {
      setBusy(false)
    }
  }

  function resetRecipeForm() {
    setSelectedRecipe(null)
    setEditingRecipeId(null)
    setRecipeForm(emptyRecipe())
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#home" onClick={(event) => event.preventDefault()}>
          <span className="brand-mark">K</span><span>Kochbuch<span className="brand-dot">.</span><small>API STUDIO</small></span>
        </a>
        <p className="nav-caption">ARBEITSBEREICH</p>
        <button className={`nav-item ${section === 'recipes' ? 'active' : ''}`} onClick={() => setSection('recipes')}>
          <span className="nav-icon">◒</span> Rezepte <span className="nav-count">{recipeCount}</span>
        </button>
        <button className={`nav-item ${section === 'books' ? 'active' : ''}`} onClick={() => setSection('books')}>
          <span className="nav-icon">▤</span> Bücher <span className="nav-count">{bookCount}</span>
        </button>
        <div className="sidebar-note">
          <span className="status-dot" />
          <div><strong>Lokale API</strong><small>localhost:3000</small></div>
        </div>
        <div className="sidebar-bottom">Ein kleines Studio zum<br />Testen deiner REST-Endpunkte.</div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">Workspace <span>/</span> <strong>{currentTitle}</strong></div>
          <button className="refresh-button" onClick={() => section === 'books' ? loadBooks().then((data) => setLastResponse(data)).catch((error) => flash('error', error.message)) : loadRecipes().then((data) => setLastResponse(data)).catch((error) => flash('error', error.message))}>
            <span>↻</span> Aktualisieren
          </button>
        </header>

        <div className="page-content">
          <section className="page-heading">
            <div>
              <p className="eyebrow">DEINE DATENBANK, ZUM ANFASSEN</p>
              <h1>{section === 'books' ? 'Bücher verwalten' : 'Rezepte verwalten'}</h1>
              <p className="subtitle">{section === 'books' ? 'Bücher suchen, ansehen und in deiner Sammlung speichern.' : 'Rezepte und Zutaten direkt über deine API erstellen und bearbeiten.'}</p>
            </div>
            <div className="heading-badge"><span>●</span> API verbunden über Proxy</div>
          </section>

          {notice && <div className={`notice ${notice.kind}`} role="status"><span>{notice.kind === 'error' ? '!' : '✓'}</span><div>{notice.message}</div><button onClick={() => setNotice(null)} aria-label="Meldung schließen">×</button></div>}

          {section === 'recipes' ? (
            <>
              <div className="stats-row">
                <article className="stat-card"><span className="stat-icon peach">◒</span><div><small>GESPEICHERTE REZEPTE</small><strong>{recipeCount}</strong></div></article>
                <article className="stat-card"><span className="stat-icon mint">◉</span><div><small>AKTUELLE ANSICHT</small><strong>{selectedRecipe ? `#${selectedRecipe.id}` : 'Alle Rezepte'}</strong></div></article>
                <article className="stat-card"><span className="stat-icon lavender">⌘</span><div><small>ENDPUNKTE</small><strong>5 aktiv</strong></div></article>
              </div>
              <div className="content-grid">
                <section className="panel list-panel">
                  <div className="panel-header"><div><p className="eyebrow">SAMMLUNG</p><h2>Alle Rezepte <span className="pill">{recipeCount}</span></h2></div><button className="small-button" onClick={() => { resetRecipeForm(); setNotice(null) }}>＋ Neu</button></div>
                  {busy && <div className="inline-loading">Lade Daten …</div>}
                  {!busy && recipes.length === 0 && <div className="empty-state"><span>◒</span><strong>Noch keine Rezepte</strong><p>Lege rechts dein erstes Rezept an.</p></div>}
                  <div className="recipe-list">
                    {recipes.map((recipe, index) => (
                      <article key={recipe.id} className={`recipe-row ${selectedRecipe?.id === recipe.id ? 'selected' : ''}`}>
                        <button className="recipe-main" onClick={() => selectRecipe(recipe.id)}>
                          <span className={`recipe-thumb tone-${index % 4}`}>{['◒', '✿', '◉', '⌁'][index % 4]}</span>
                          <span className="recipe-copy"><strong>{recipe.title}</strong><small>{recipe.minuten} Min. <i /> {recipe.portionen} Portionen</small></span>
                        </button>
                        <span className="rating">★ {Number(recipe.bewertung).toFixed(1)}</span>
                        <button className="row-arrow" onClick={() => selectRecipe(recipe.id)} aria-label={`${recipe.title} öffnen`}>↗</button>
                      </article>
                    ))}
                  </div>
                  <div className="endpoint-hint"><code>GET /recipes</code><span>Liste · GET /recipes/:id Details</span></div>
                </section>

                <section className="panel form-panel">
                  <div className="panel-header form-heading"><div><p className="eyebrow">{editingRecipeId ? `REZEPT #${editingRecipeId}` : 'NEUER EINTRAG'}</p><h2>{editingRecipeId ? 'Rezept bearbeiten' : 'Rezept anlegen'}</h2></div>{editingRecipeId && <button className="text-button" onClick={resetRecipeForm}>Abbrechen</button>}</div>
                  <form onSubmit={saveRecipe} className="stack-form">
                    <Field label="Rezeptname"><input required value={recipeForm.title} onChange={(e) => setRecipeForm({ ...recipeForm, title: e.target.value })} placeholder="z. B. Zitronen-Risotto" /></Field>
                    <div className="field-grid three">
                      <Field label="Minuten"><input required type="number" min="1" step="1" value={recipeForm.minuten} onChange={(e) => setRecipeForm({ ...recipeForm, minuten: e.target.value })} placeholder="30" /></Field>
                      <Field label="Portionen"><input required type="number" min="1" step="1" value={recipeForm.portionen} onChange={(e) => setRecipeForm({ ...recipeForm, portionen: e.target.value })} placeholder="2" /></Field>
                      <Field label="Bewertung"><input required type="number" min="0" max="5" step="0.1" value={recipeForm.bewertung} onChange={(e) => setRecipeForm({ ...recipeForm, bewertung: e.target.value })} placeholder="4.5" /></Field>
                    </div>
                    <Field label="Anleitung"><textarea required rows="3" value={recipeForm.anleitung} onChange={(e) => setRecipeForm({ ...recipeForm, anleitung: e.target.value })} placeholder="Beschreibe die Zubereitung …" /></Field>
                    {!editingRecipeId && <div className="ingredients-block"><div className="ingredients-title"><strong>Zutaten</strong><button type="button" className="text-button" onClick={addIngredient}>＋ Hinzufügen</button></div>
                      {recipeForm.zutaten.map((ingredient, index) => <div className="ingredient-row" key={index}><input aria-label="Zutat" value={ingredient.name} onChange={(e) => changeIngredient(index, 'name', e.target.value)} placeholder="Zutat" /><input aria-label="Menge" value={ingredient.menge} onChange={(e) => changeIngredient(index, 'menge', e.target.value)} placeholder="Menge, z. B. 200 g" /><button type="button" className="remove-ingredient" onClick={() => removeIngredient(index)} aria-label="Zutat entfernen">×</button></div>)}
                    </div>}
                    {editingRecipeId && <p className="form-hint">Über diesen Endpunkt werden die Rezeptfelder aktualisiert. Zutaten bleiben dabei unverändert.</p>}
                    <button className="primary-button" disabled={busy}>{busy ? 'Bitte warten …' : editingRecipeId ? 'Änderungen speichern　↗' : 'Rezept erstellen　↗'}</button>
                  </form>
                  <div className="danger-zone"><div><strong>Rezept löschen</strong><small>Benötigt den API-Key im Header <code>apikey</code>.</small></div><button className="delete-button" disabled={!editingRecipeId || busy} onClick={() => deleteRecipe(editingRecipeId)}>Löschen</button></div>
                  <Field label="API-Key für geschützte Aktionen"><input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="API_KEY aus deiner .env-Datei" autoComplete="off" /></Field>
                </section>
              </div>
            </>
          ) : (
            <div className="books-layout">
              <section className="panel book-controls">
                <div className="panel-header"><div><p className="eyebrow">SAMMLUNG</p><h2>Bücher <span className="pill">{bookCount}</span></h2></div><button className="small-button" onClick={() => loadBooks().then((data) => flash('success', 'Bücher geladen.', data)).catch((error) => flash('error', error.message))}>↻ Laden</button></div>
                <form className="search-form" onSubmit={searchBooks}><Field label="OpenLibrary-Suche"><div className="input-action"><input value={bookQuery} onChange={(e) => setBookQuery(e.target.value)} placeholder="Titel oder Autor suchen …" /><button aria-label="Suchen">⌕</button></div></Field><small>GET /books/search?query=…</small></form>
                <form className="search-form" onSubmit={findBook}><Field label="Buch über ID laden"><div className="input-action"><input inputMode="numeric" value={lookupId} onChange={(e) => setLookupId(e.target.value)} placeholder="z. B. 1" /><button aria-label="Buch laden">↗</button></div></Field><small>GET /books/:id</small></form>
                <div className="endpoint-hint"><code>GET /books</code><span>{busy ? 'Lade …' : `${bookCount} Bücher`}</span></div>
              </section>
              <div className="books-right">
                <section className="panel form-panel book-form-panel"><div className="panel-header"><div><p className="eyebrow">NEUER EINTRAG</p><h2>Buch speichern</h2></div></div>
                  <form onSubmit={createBook} className="stack-form">
                    <Field label="Titel"><input required value={bookForm.title} onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })} placeholder="Titel des Buchs" /></Field>
                    <Field label="Autor"><input required value={bookForm.author} onChange={(e) => setBookForm({ ...bookForm, author: e.target.value })} placeholder="Vor- und Nachname" /></Field>
                    <Field label="Erscheinungsdatum" hint="Optional · Format JJJJ-MM-TT"><input type="date" value={bookForm.release_date} onChange={(e) => setBookForm({ ...bookForm, release_date: e.target.value })} /></Field>
                    <button className="primary-button" disabled={busy}>Buch anlegen　↗</button>
                  </form>
                </section>
                <section className="panel table-panel"><div className="panel-header"><div><p className="eyebrow">DEINE BIBLIOTHEK</p><h2>Gespeicherte Bücher</h2></div></div>
                  {visibleBooks.length === 0 ? <div className="empty-state compact"><span>▤</span><strong>Keine Bücher in dieser Ansicht</strong><p>Lade die Sammlung oder suche online.</p></div> : <div className="book-list">{visibleBooks.map((book, index) => <article className="book-row" key={book.id}><span className={`book-cover cover-${index % 4}`}>BOOK<br /><b>{String(book.id).padStart(2, '0')}</b></span><div className="book-info"><strong>{book.title}</strong><small>{book.author}</small><small>{book.release_date ? new Date(book.release_date).toLocaleDateString('de-DE') : 'Erscheinungsdatum unbekannt'}</small></div><span className="book-rating">{book.average_rating == null ? '—' : `★ ${Number(book.average_rating).toFixed(1)}`}</span></article>)}</div>}
                  <div className="endpoint-hint"><code>POST /books</code><span>Titel + Autor erforderlich · doppelte Bücher geben 409 zurück</span></div>
                </section>
              </div>
            </div>
          )}

          {lastResponse !== null && <details className="response-panel"><summary><span>↳</span> Letzte API-Antwort anzeigen <small>JSON</small></summary><pre>{JSON.stringify(lastResponse, null, 2)}</pre></details>}
          <footer className="page-footer"><span>KOCHBUCH API STUDIO</span><span>GET · POST · PUT · DELETE</span></footer>
        </div>
      </main>
    </div>
  )
}

export default App
