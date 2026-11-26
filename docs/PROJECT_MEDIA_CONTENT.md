# Project Media Content Sheet (EN / TR)

> **Status:** Prepared for Admin UI entry after separate owner authorization and database migration. No database records were modified in Phase 2.
> **Formatting note:** All pasteable text fields below are plain text (no Markdown bold, backticks, links, emails, local ports, or internal database names) because public project detail pages render them with `white-space: pre-line` and admin validation rejects contact-like strings.
> **GitHub links:** `githubUrl` is intentionally left `null` for both projects until the owner confirms public repository visibility.

---

## 1. RecoMind (update existing record)

### Metadata & Media Fields

- **Slug:** `recomind`
- **Title:** `RecoMind`
- **Category slug:** `recommendation`
- **IsFeatured:** `true`
- **IsPublished:** `true`
- **SortOrder:** `0`
- **Technologies (8):** `Python`, `Django REST Framework`, `FastAPI`, `PostgreSQL`, `pgvector`, `Sentence Transformers`, `scikit-learn`, `JavaScript`
- **imageUrl (Cover / Poster):** `/media/projects/recomind/screenshots/06-personalized-movies.webp`
- **demoVideoUrlEn:** `/media/projects/recomind/video/recomind-demo-final-en.mp4`
- **demoVideoUrlTr:** `/media/projects/recomind/video/recomind-demo-final-tr.mp4`
- **githubUrl:** `null` *(pending owner confirmation of public repository visibility)*
- **demoUrl:** `null`

### SummaryEn (236 chars)

```text
A multi-category movie, TV series, and book recommendation platform combining 384-dimensional Sentence Transformers embeddings, rating-weighted K-means taste clustering, and cosine similarity over PostgreSQL and pgvector.
```

### SummaryTr (247 chars)

```text
Film, dizi ve kitap keşfini birleştiren; PostgreSQL ve pgvector üzerinde 384 boyutlu Sentence Transformers embedding'leri, puanlama ağırlıklı K-means kümeleme ve kosinüs benzerliği kullanan kişiselleştirilmiş öneri platformu.
```

### DescriptionEn

```text
RecoMind is a multi-category discovery and recommendation platform for movies, TV series, and books, developed by a three-member Computer Engineering graduation team. My role focused on the recommendation system and model pipeline: embedding-based ranking algorithms, weighted K-means clustering and cosine similarity scoring, cold-start fallbacks, PostgreSQL and pgvector integration, and offline ETL embedding scripts. Teammates built the web frontend/backend integration and the Flutter mobile codebase.

The platform serves a verified catalog of 4,916 real records (2,077 movies, 984 TV series, and 1,855 books) backed by 37,067 person records and 100% 384-dimensional all-MiniLM-L6-v2 embeddings. Through the responsive web interface, users browse and filter categories, search across all media types, inspect cast and author details, save favorites, and submit 1–10 ratings and reviews. Each rating persists to PostgreSQL and dynamically updates personalized recommendations on subsequent requests.

Scope notes: Recommendations use deterministic similarity and clustering over precomputed embeddings rather than a generative LLM chatbot or online neural training. Displayed scores are internal ranking values, not calibrated probabilities. Flutter mobile source code is included in the project repository, while the demo showcases the live responsive web interface.

This product uses the TMDB API but is not endorsed or certified by TMDB. Poster and book cover imagery remains the property of its respective owners.
```

### DescriptionTr

```text
RecoMind; Bilgisayar Mühendisliği bitirme projesi kapsamında üç kişilik bir ekip tarafından geliştirilen, film, dizi ve kitap kategorilerini tek çatıda birleştiren kişiselleştirilmiş keşif ve öneri platformudur. Projedeki temel sorumluluğum öneri sistemi ve model geliştirme katmanıydı: embedding tabanlı sıralama algoritmaları, puanlama ağırlıklı K-means kümeleme ve kosinüs benzerliği skorlaması, cold-start geri dönüş mekanizmaları, PostgreSQL ve pgvector entegrasyonu ile çevrimdışı ETL embedding aktarım scriptleri. Ekip arkadaşlarım web arayüzü/backend entegrasyonu ile Flutter mobil uygulama katmanını geliştirdi.

Platform; 2.077 film, 984 dizi ve 1.855 kitaptan oluşan 4.916 gerçek katalog kaydı, 37.067 kişi kaydı ve tamamı için üretilmiş 384 boyutlu all-MiniLM-L6-v2 vektörleri üzerinde çalışır. Duyarlı web arayüzünde kullanıcılar kategori ve tür filtreleyebilir, çoklu kategoride anlık arama yapabilir, oyuncu ve yazar detaylarını inceleyebilir, favori listesi oluşturabilir ve 1–10 arası puan ile yorum bırakabilir. Kaydedilen her puan bir sonraki öneri çağrısında kişiselleştirilmiş sıralamayı canlı olarak günceller.

Kapsam notları: Öneri motoru üretken bir LLM sohbet botu veya çevrimiçi sinir ağı eğitimi değil, önceden hesaplanmış embedding'ler üzerinde deterministik benzerlik ve kümeleme skorlaması kullanır. Öneri skorları kalibre edilmiş olasılık yüzdeleri değil, sıralama değerleridir. Flutter mobil kaynak kodu projede yer almakta olup demo canlı duyarlı web arayüzünü gösterir.

Bu ürün TMDB API'sini kullanır ancak TMDB tarafından onaylanmamış veya sertifikalandırılmamıştır. Afiş ve kitap kapağı görsellerinin hakları ilgili sahiplerine aittir.
```

### GoalEn

```text
Enable users to discover relevant movies, TV series, and books from a unified catalog based on semantic content similarity and personal rating history rather than static popularity lists alone.
```

### GoalTr

```text
Kullanıcıların yalnızca genel popülerlik listelerine bağlı kalmadan, içeriklerin anlamsal benzerliklerine ve kendi puanlama geçmişlerine göre film, dizi ve kitap keşfetmesini sağlamak.
```

### ArchitectureEn

```text
Web SPA (HTML, CSS, Vanilla JavaScript) communicates with a Django REST Framework API handling JWT authentication, relational catalog management, favorites, ratings, and reviews. For personalized recommendations, Django calls an isolated FastAPI recommendation service that reads user ratings and 384-dimensional L2-normalized pgvector embeddings from PostgreSQL, computes ranked candidate IDs, and returns them to Django for metadata and artwork enrichment.

Offline ETL pipelines ingest metadata from TMDB, OMDb, and Google Books APIs and encode combined item metadata with Sentence Transformers (all-MiniLM-L6-v2) into PostgreSQL pgvector columns.
```

### ArchitectureTr

```text
HTML, CSS ve Vanilla JavaScript tabanlı web uygulaması; JWT kimlik doğrulama, katalog yönetimi, favoriler, puanlama ve yorum işlemlerini yürüten Django REST Framework API katmanıyla iletişim kurar. Kişiselleştirilmiş öneri isteklerinde Django, bağımsız bir FastAPI öneri servisini çağırır; FastAPI servisi PostgreSQL üzerindeki kullanıcı puanları ile 384 boyutlu L2-normalize pgvector vektörlerini kullanarak sıralı içerik kimliklerini üretir ve Django bunları metaveri ile zenginleştirerek istemciye döner.

Çevrimdışı ETL akışları TMDB, OMDb ve Google Books API kaynaklarından alınan metaverileri Sentence Transformers (all-MiniLM-L6-v2) modeliyle vektörleştirip PostgreSQL pgvector sütunlarına aktarır.
```

### ChallengesEn

```text
1. Cold-start users have no rating history yet still need meaningful initial recommendations across overall and genre-filtered views.
2. Users often enjoy multiple distinct genres simultaneously, so averaging all rated items into a single vector blurs separate taste clusters.
3. Pure cosine similarity can over-concentrate recommendations on near-duplicate items from a single franchise or niche.
```

### ChallengesTr

```text
1. Henüz hiç puan vermemiş kullanıcıların (cold-start) hem genel görünümde hem tür filtreli ekranlarda anlamlı başlangıç önerileri görmesi gerekiyordu.
2. Kullanıcıların birbirinden farklı tür zevkleri tek bir ortalama vektörde toplandığında ayrı ilgi kümeleri kaybolabiliyordu.
3. Yalnızca kosinüs benzerliğine dayalı sıralama, aynı seriden veya dar bir alt türden birbirine çok yakın içerikleri art arda getirebiliyordu.
```

### SolutionsEn

```text
1. Implemented automatic cold-start fallbacks that return top catalog-rated movies and TV shows (or popularity-ranked books) when no user ratings exist, seamlessly transitioning to personalized ranking as soon as ratings are saved.
2. Combined a rating-weighted user profile vector with weighted scikit-learn K-means clustering (k = min(3, n)) so each candidate is scored against both the global preference vector and the nearest taste cluster center.
3. Blended content similarity (0.55), catalog rating (0.35), and community review average (0.10) with genre weighting and a diversity penalty for movies and TV series, and paired cosine similarity with category overlap boosting for books.
```

### SolutionsTr

```text
1. Puan geçmişi olmayan kullanıcılar için film ve dizilerde en yüksek katalog puanlı yapımları, kitaplarda ise popülerlik sıralamasını döndüren cold-start geri dönüşleri eklendi; ilk puan kaydedildiği anda canlı kişiselleştirmeye geçiş sağlandı.
2. Puan ağırlıklı kullanıcı profil vektörü, scikit-learn ağırlıklı K-means kümeleme (k = min(3, n)) ile birleştirilerek her aday içerik hem genel kullanıcı vektörüne hem en yakın zevk kümesi merkezine göre puanlandı.
3. Film ve dizilerde içerik benzerliği (0.55), katalog puanı (0.35) ve topluluk puan ortalaması (0.10) bileşenleri tür ağırlığı ve çeşitlilik cezası ile dengelendi; kitaplarda kosinüs benzerliği kategori örtüşme katkısıyla birleştirildi.
```

### Gallery Images (10)

| SortOrder | Url | AltEn | AltTr |
|---:|---|---|---|
| 0 | `/media/projects/recomind/screenshots/06-personalized-movies.webp` | Personalized movie recommendations generated after rating The Matrix 10 out of 10 | Matrix filmine 10 üzerinden 10 puan verildikten sonra üretilen kişiselleştirilmiş film önerileri |
| 1 | `/media/projects/recomind/screenshots/01-home.webp` | RecoMind home page displaying movie, TV series, and book poster mosaics | RecoMind ana sayfasında film, dizi ve kitap afiş mozaikleri |
| 2 | `/media/projects/recomind/screenshots/02-movies-catalog.webp` | Movies catalog view displaying real film entries with posters and ratings | Gerçek film afişleri ve puanlarıyla film kataloğu görünümü |
| 3 | `/media/projects/recomind/screenshots/03-tv-catalog.webp` | TV series catalog view with genre filtering and ratings | Tür filtreleme ve puan bilgileriyle dizi kataloğu görünümü |
| 4 | `/media/projects/recomind/screenshots/04-books-catalog.webp` | Books catalog filtered by the Science category | Bilim kategorisine göre filtrelenmiş kitap kataloğu |
| 5 | `/media/projects/recomind/screenshots/05-detail-interaction.webp` | Movie detail view showing favorite toggle, 10 out of 10 rating, and saved community review | Favori durumu, 10 üzerinden 10 puanlama ve kaydedilen yorumla film detay ekranı |
| 6 | `/media/projects/recomind/screenshots/07-personalized-tv.webp` | Personalized TV series recommendations generated from rating Dark 9 out of 10 | Dark dizisine 9 üzerinden 10 puan verildikten sonra üretilen kişiselleştirilmiş dizi önerileri |
| 7 | `/media/projects/recomind/screenshots/08-personalized-books.webp` | Personalized cosmology and astronomy book recommendations generated from user ratings | Kullanıcı puanlarına göre üretilen kozmoloji ve astronomi kitap önerileri |
| 8 | `/media/projects/recomind/screenshots/09-favorites.webp` | Favorites page organized across Movies, TV Series, and Books tabs | Film, dizi ve kitap sekmeleriyle Favorilerim sayfası |
| 9 | `/media/projects/recomind/screenshots/10-profile-reviews.webp` | User profile screen listing persisted ratings and written reviews | Kaydedilen puan ve yorum geçmişini gösteren kullanıcı profili ekranı |

---

## 2. DocuMind (create new record)

> **Authorship note:** Neutral wording is used intentionally — no solo or team authorship claim is made until confirmed by the owner.

### Metadata & Media Fields

- **Slug:** `documind`
- **Title:** `DocuMind`
- **Category slug:** `full-stack` *(proposed existing category; owner may change)*
- **IsFeatured:** `true`
- **IsPublished:** `true` *(after owner review)*
- **SortOrder:** `1` *(proposed)*
- **Technologies (8):** `Next.js`, `ASP.NET Core 9`, `FastAPI`, `PostgreSQL`, `pgvector`, `Google Gemini`, `Sentence Transformers`, `Tesseract OCR`
- **imageUrl (Cover / Poster):** `/media/projects/documind/screenshots/03-turkish-semantic-search.webp`
- **demoVideoUrlEn:** `/media/projects/documind/video/documind-demo-final-en.mp4`
- **demoVideoUrlTr:** `/media/projects/documind/video/documind-demo-final-tr.mp4`
- **githubUrl:** `null` *(pending owner confirmation of public repository visibility)*
- **demoUrl:** `null`

### SummaryEn (245 chars)

```text
An AI-assisted document management and cross-lingual semantic search platform built with Next.js, ASP.NET Core 9, FastAPI, PostgreSQL with pgvector, Google Gemini summarization, Tesseract OCR fallback, and local multilingual embeddings.
```

### SummaryTr (248 chars)

```text
Next.js, ASP.NET Core 9, FastAPI ve PostgreSQL (pgvector) ile geliştirilen; Google Gemini özetleme, Tesseract OCR geri dönüşü ve yerel çok dilli embedding'lerle çapraz dilli hibrit semantik arama sunan belge yönetim platformu.
```

### DescriptionEn

```text
DocuMind is a multi-tier document management and semantic search platform separating core API security and storage from asynchronous AI processing. Users upload PDF and DOCX documents to an isolated account, where a Python FastAPI AI service extracts text with PyMuPDF or python-docx, applies parallel Tesseract OCR fallback on image-only PDF pages, generates an 8–10 sentence summary and 10 keywords via Google Gemini, and computes local 384-dimensional multilingual embeddings (paraphrase-multilingual-MiniLM-L12-v2) stored in PostgreSQL with pgvector.

The portfolio demo showcases an end-to-end live workflow over real public NASA and U.S. Department of Energy PDFs: uploading a new PDF document, watching the asynchronous status transition from Processing to Completed as Gemini 2.5 Flash produces the summary and 10 keywords live, switching between grid and table library views, running cross-lingual Turkish semantic searches that retrieve English PDFs, combining exact title and semantic hybrid ranking, inspecting saved analyses, viewing original PDFs inline via an authenticated stream, and toggling light and dark themes.

Scope notes: Displayed match percentages represent DocuMind's computed hybrid ranking score rather than a calibrated statistical probability. DOCX extraction, Google OAuth sign-in, and a Flutter mobile client exist in the codebase outside this web demonstration.
```

### DescriptionTr

```text
DocuMind; temel API güvenliği ve belge yönetimini asenkron yapay zekâ işleme katmanından ayıran çok katmanlı bir belge yönetimi ve çapraz dilli semantik arama platformudur. Kullanıcılar izole hesaplarına PDF ve DOCX belgeleri yükler; Python FastAPI tabanlı AI servisi PyMuPDF veya python-docx ile metin çıkarır, görsel tabanlı PDF sayfalarında paralel Tesseract OCR geri dönüşü uygular, Google Gemini ile 8–10 cümlelik özet ve 10 anahtar kelime üretir ve yerel 384 boyutlu çok dilli embedding'leri (paraphrase-multilingual-MiniLM-L12-v2) PostgreSQL pgvector sütununda saklar.

Portföy demosu, gerçek kamu PDF belgeleri (NASA ve ABD Enerji Bakanlığı dokümanları) üzerinde uçtan uca canlı akışı gösterir: yeni bir PDF belgesinin yüklenmesi, belgenin İşleniyor durumundan Tamamlandı durumuna geçerek Gemini 2.5 Flash özetini ve 10 anahtar kelimesini canlı olarak üretmesi, kart ve tablo görünümleri arasında geçiş, Türkçe sorgularla İngilizce PDF belgelerini bulan çapraz dilli semantik arama, birebir başlık ve semantik benzerliği birleştiren hibrit arama, yetkilendirmeli dahili PDF önizleme ve açık/koyu tema geçişi.

Kapsam notları: Arama sonuçlarındaki eşleşme yüzdeleri istatistiksel doğruluk olasılığı değil, hesaplanan hibrit sıralama skorudur. DOCX metin çıkarımı, Google OAuth girişi ve Flutter mobil istemci kaynak kodda yer almakta olup bu web demosunda ayrıca çalıştırılmamıştır.
```

### GoalEn

```text
Turn collections of unstructured PDF and DOCX documents into a searchable, per-user knowledge library with automated summarization, keyword extraction, and cross-lingual semantic retrieval.
```

### GoalTr

```text
Yapılandırılmamış PDF ve DOCX belge arşivlerini; otomatik özetleme, anahtar kelime çıkarımı ve çapraz dilli semantik arama destekli, kullanıcı bazında izole bir belge kütüphanesine dönüştürmek.
```

### ArchitectureEn

```text
The Next.js App Router frontend (with an additional Flutter mobile client in the repository) authenticates via JWT Bearer tokens against an ASP.NET Core 9 Web API. The API enforces strict per-user document ownership, stores uploaded files under per-user storage directories, persists metadata and pgvector embeddings in PostgreSQL, and dispatches non-blocking background processing calls to the FastAPI AI service.

At query time, the API executes three-stage hybrid retrieval strictly scoped to the authenticated user: case-insensitive PostgreSQL ILIKE title/filename matches receive priority score 1.0; the query is embedded locally through FastAPI without external LLM API calls and matched by pgvector cosine distance; and semantic candidates are ranked as 0.7 times semantic similarity plus 0.3 times keyword/title overlap boost, with automatic fallback to literal matching if the embedding service is unavailable.
```

### ArchitectureTr

```text
Next.js App Router web arayüzü (ve kaynak kodda yer alan Flutter mobil istemci), JWT Bearer kimlik doğrulamasıyla ASP.NET Core 9 Web API katmanına bağlanır. API kullanıcı bazlı sıkı belge sahipliği uygular, yüklenen dosyaları kullanıcıya özel klasörlerde saklar, metaveri ile pgvector vektörlerini PostgreSQL'de tutar ve yükleme sonrasında FastAPI AI servisine bloklamayan arka plan işleme isteği gönderir.

Arama sırasında yalnızca oturum açan kullanıcının belgeleri üzerinde üç aşamalı hibrit getirme çalışır: PostgreSQL ILIKE başlık/dosya adı eşleşmeleri 1.0 öncelik skoru alır; sorgu harici LLM kotası harcamadan FastAPI üzerinden yerel olarak vektörleştirilip pgvector kosinüs mesafesiyle karşılaştırılır; semantik adaylar 0.7 semantik benzerlik ve 0.3 anahtar kelime/başlık güçlendirmesi formülüyle sıralanır. Embedding servisi erişilemezse sistem isim bazlı aramaya güvenli geri dönüş yapar.
```

### ChallengesEn

```text
1. Mixed or scanned PDFs contain image-only pages where standard embedded text extraction returns almost no text.
2. Relying on an external LLM API to embed every search query adds latency and breaks search when daily API quotas run out.
3. Pure vector similarity can rank exact document titles below thematically similar files, while exposing uploaded PDFs via static public directories would violate per-user isolation.
```

### ChallengesTr

```text
1. Taranmış veya karma PDF dosyalarındaki görsel tabanlı sayfalarda gömülü metin çıkarımı yetersiz kalıyordu.
2. Her arama sorgusunda harici bir LLM API'siyle vektör üretmek gecikmeyi artırıyor ve günlük API kotası dolduğunda aramayı kesintiye uğratabiliyordu.
3. Saf vektör araması birebir belge adı sorgularını geri planda bırakabiliyor; yüklenen PDF'lerin herkese açık statik dizinden sunulması ise kullanıcı izolasyonunu bozabiliyordu.
```

### SolutionsEn

```text
1. Added page-level character-threshold detection (fewer than 10 non-whitespace characters) triggering parallel Tesseract OCR fallback (ThreadPoolExecutor, Turkish and English) only on image-only pages.
2. Decoupled query embedding from Gemini using a local multilingual SentenceTransformer (paraphrase-multilingual-MiniLM-L12-v2), keeping cross-lingual search fast and independent of external generation quotas.
3. Combined literal ILIKE title matching (1.0 priority) with the 0.7 / 0.3 semantic-plus-keyword hybrid score, and streamed original PDFs through a JWT-protected endpoint with HTTP range support rendered inside a temporary client-side blob iframe.
```

### SolutionsTr

```text
1. Sayfa bazında karakter eşiği kontrolü (10 boşluk dışı karakterden az) eklenerek yalnızca görsel tabanlı sayfalarda paralel Tesseract OCR fallback (ThreadPoolExecutor, Türkçe ve İngilizce) otomatik devreye alındı.
2. Sorgu vektörleştirmesi Gemini katmanından ayrılıp yerel çok dilli SentenceTransformer (paraphrase-multilingual-MiniLM-L12-v2) modeline taşındı; böylece çapraz dilli arama harici kota bağımsız ve düşük gecikmeli hale geldi.
3. Birebir ILIKE başlık eşleşmesi (1.0 öncelik) 0.7 / 0.3 semantik ve anahtar kelime hibrit skoruyla birleştirildi; orijinal PDF dosyaları ise HTTP range destekli, JWT korumalı API ucu üzerinden alınıp istemci tarafında geçici blob iframe içinde önizlendi.
```

### Gallery Images (7)

| SortOrder | Url | AltEn | AltTr |
|---:|---|---|---|
| 0 | `/media/projects/documind/screenshots/01-dashboard-grid.webp` | DocuMind dashboard grid showing semantic search bar, PDF/DOCX upload zone, and document cards | Semantik arama çubuğu, PDF/DOCX yükleme alanı ve belge kartlarını gösteren DocuMind paneli |
| 1 | `/media/projects/documind/screenshots/02-document-library-list.webp` | Document library table view displaying titles, timestamps, processing statuses, and keywords | Başlık, tarih, işleme durumu ve anahtar kelimeleri gösteren tablo görünümü |
| 2 | `/media/projects/documind/screenshots/03-turkish-semantic-search.webp` | Cross-lingual Turkish semantic search retrieving Energy Saver Guide as top match | Türkçe çapraz dilli semantik aramada Energy Saver Guide belgesinin ilk sırada listelenmesi |
| 3 | `/media/projects/documind/screenshots/04-english-semantic-search.webp` | Conceptual English semantic search matching Webb Space Telescope Fact Sheet | İngilizce kavramsal semantik aramada Webb Space Telescope Fact Sheet eşleşmesi |
| 4 | `/media/projects/documind/screenshots/05-ai-analysis-detail.webp` | Document detail page showing Completed status, 10 extracted keywords, Gemini summary, and model attribution | Tamamlandı durumu, 10 anahtar kelime, Gemini özeti ve model bilgisini gösteren belge detay sayfası |
| 5 | `/media/projects/documind/screenshots/06-original-pdf-preview.webp` | Inline authenticated PDF preview rendered inside the document detail page | Belge detay sayfası içinde yetkilendirmeli dahili PDF önizleme görünümü |
| 6 | `/media/projects/documind/screenshots/07-energy-saver-detail.webp` | Energy Saver Guide detail view with generated Gemini summary and 10 keywords | Energy Saver Guide için üretilmiş Gemini özeti ve 10 anahtar kelime detay görünümü |

---

## 3. Outdated Desktop Source Documentation Notes (Untouched by Instruction)

Per owner instruction, the original Desktop files under `Portfolio_Demo_Assets\DocuMind\` were kept strictly unchanged. The following items in those source files are outdated relative to the verified 113.6 s final videos (`documind-demo-final-en.mp4` and `documind-demo-final-tr.mp4`):

1. `DocuMind\README.md` and `DocuMind\content\PORTFOLIO_CONTENT.md` still reference `video/documind-demo.mp4` (90.32 s, now moved into `DocuMind\archive\`).
2. Both documents state that no new live PDF upload or Gemini API generation call was triggered during final video capture; visual inspection of both 113.6 s final videos confirmed a live PDF upload (`Kuiper Belt and Oort Cloud Lithograph.pdf`, ~3.0 s), live `Processing`/`Isleniyor` → `Completed`/`Tamamlandi` status transition (~6.0–15.0 s), and live `models/gemini-2.5-flash` summary + 10-keyword output (~15.0–24.0 s).
3. The corrected descriptions above in Section 2 supersede those outdated notes for `Portfolio_web`.
