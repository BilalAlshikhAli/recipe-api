-- ____________________________Tebelle Erstellen______________________________________

CREATE TABLE IF NOT EXISTS "rezepte" (
    "id" SERIAL NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "minuten" INTEGER NOT NULL,
    "portionen" INTEGER NOT NULL,
    "anleitung" TEXT NOT NULL,
    "bewertung" DECIMAL(8, 2) NOT NULL
);
ALTER TABLE 
    "rezepte" ADD PRIMARY KEY("id");


CREATE TABLE IF NOT EXISTS "zutaten"(
    "id" SERIAL NOT NULL,
    "name" VARCHAR(255) NULL
);
ALTER TABLE
    "zutaten" ADD PRIMARY KEY("id");


CREATE TABLE IF NOT EXISTS "rezept_zutaten"(
    "zutat_id" INTEGER NOT NULL,
    "rezept_id" INTEGER NOT NULL,
    "menge" VARCHAR(100) NOT NULL
);
ALTER TABLE
    "rezept_zutaten" ADD PRIMARY KEY("rezept_id", "zutat_id");
ALTER TABLE
    "rezept_zutaten" ADD CONSTRAINT "rezept_zutaten_rezept_id_foreign" FOREIGN KEY("rezept_id") REFERENCES "rezepte"("id");
ALTER TABLE
    "rezept_zutaten" ADD CONSTRAINT "rezept_zutaten_zutat_id_foreign" FOREIGN KEY("zutat_id") REFERENCES "zutaten"("id");

--_________________________________BOOK___________________________
CREATE TABLE books (
    id serial primary key,
    title varchar NOT NULL,
    author varchar NOT NULL,
    release_date DATE
);

-- Jede Kombination aus Titel + Autor nur einmal, ohne Rücksicht auf Groß-/Kleinschreibung.
-- Leerzeichen am Rand entfernt schon der Service vor dem Insert.
CREATE UNIQUE INDEX books_title_author_unique ON books (lower(title), lower(author));

CREATE TABLE movies (
    id serial primary key,
    title varchar NOT NULL,
    year integer NOT NULL,
    director varchar NOT NULL,
    editor varchar NOT NULL,
    cinematographer varchar NOT NULL
);

-- Jedes Genre gibt es nur einmal
CREATE TABLE genres (
    id serial primary key,
    name varchar NOT NULL UNIQUE
);

-- n:m-Beziehung: ein Film hat mehrere Genres, ein Genre gehört zu mehreren Filmen
-- jede Zeile = "Film X hat Genre Y"
CREATE TABLE movie_genres (
    movie_id integer NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
    genre_id integer NOT NULL REFERENCES genres(id) ON DELETE CASCADE,
    PRIMARY KEY (movie_id, genre_id)   -- dieselbe Kombination darf nur einmal vorkommen
);


--_________________________________REVIWE________________
CREATE TABLE IF NOT EXISTS reviews (
    id serial PRIMARY KEY,
    book_id integer NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    author varchar(255) NOT NULL,
    rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment text NOT NULL
);
