# Design system

Source: `design/situs.fig` (site), `design/dasbor.fig` (dashboard, pages "Layar terang" and "Layar gelap"), pictures next to
them. The drawing wins over this page when they differ; then fix this page.

## Brand
Ink `#0A0A0B`, Paper `#F4F4F5`, Ember `#FF5A1F`. The B logo comes from the final files of the portfolio project; never redraw
it. Text on Ember is Ink, never white. Ember is never thin text on a light page. The site's icon is the B with ember dots, the
dashboard's is ink on ember; `apps/web/scripts/icons.ts` draws both.

## Site
- Headings **Gabarito** 800, tracking -0.028em, line height 0.94, up to 296 px. Text **Geist** 500 and 600. Sentence case.
- One world per section, edge to edge:

| Section | Page | Object |
|---|---|---|
| Opening, line, closing | `#0A0A0B`, line `#0C0D0E` | B, wordmark `#F4F4F5` |
| CatatKerja | `#2563EB` | white check, stroke 130 on a 1440 canvas |
| CatatSaldo | `#EBDCC3`, jar `#17140F` | balls `#F5EFE4 #D9CDB9 #BDB19B #9A8F7B #EFC27E` |
| CatatBerkas | `#F5F5F7`, blue `#0071E3` | white paper |
| Pairdraw | `#FF5B2E` | white curve and handle |
| Awet | `#141512`, water `#9ADFE2` | digits inverted under water |
| Other projects | `#FFFFFF` | list |
| Switch | `#F4F4F5` | ink track |

Pages of the products add shades of their own world, as tokens in `packages/ui/tokens.css` or in the CSS of the page:

| Page | Colours |
|---|---|
| `/catatkerja` | navy `#0B1F5C`, pale `#DCE8FF`, its dock `#C3D6FB`, slate `#33415F`, slip `#4A5570`, dusk `#1B3FA8`, sea `#102A75`, bar `#2B4699`, mist `#C9D6FA`, night `#081230`, soft night `#1D2B57` |
| `/catatberkas`, `/catatsaldo`, `/pairdraw`, `/awet` | named at the top of `apps/web/src/styles/pages/<slug>.css`; nothing else uses them |

- Buttons: pills, 52 to 68 high, icon 18 to 20. No shadows, no gradients, no glass, no cards in cards.
- Logos are the real files of each product, also CatatBerkas (the drawings still show a folder there).
- Form: field `#F1F1F3`, hint `#5C5C66`, text on dark `#B4B4BD`, error `#B42318`.

## Dashboard and Android
One timeline from edge to edge, one huge number per screen, no sidebar, no cards. Geist everywhere.

| Token | Light | Dark |
|---|---|---|
| page | `#FFFFFF` | `#0C0D0E` |
| ink | `#0C0D0E` | `#F5F6F7` |
| ink second | `#5C6066` | `#A3A8AF` |
| soft (buttons, fields) | `#F1F2F3` | `#1D1F22` |
| selected | `#FFFFFF` | `#3A3E44` |
| line | `#E6E8EA` | `#2A2D31` |
| chart area | `#F4F5F6` | `#17191B` |
| popover | `#FFFFFF` | `#17191B` |
| ok | `#12733A` | `#5CC98A` |
| danger text / fill | `#C0261B` / `#C0261B` | `#FF8A7E` / `#C0261B` |
| danger soft | `#FCEBEA` | `#3A1A17` |
| CatatKerja / CatatSaldo | `#2563EB` / `#B98635` | `#4C82F7` / `#EFC27E` |
| dock / its marker | `#0C0D0E` / `#FFFFFF` | `#26292D` / `#F5F6F7` |
| today (the ball) | `#FF5A1F` | `#FF5A1F` |
| new story | `#C23A08` | `#C23A08` |
| review pin | `#FFD54A` | `#FFD54A` |
| neutral | `#D5D8DC` | `#3A3E44` |

- Type: 136 hero (laptop), 104 hero (phone), 44 page title, 26 name, 18 to 20 section, 15 body, 13 second. Weights 500 and 600.
- Radii: 14 logo tile, 20 to 22 field, 24 to 32 panel, full for buttons and chips. Touch targets at least 44 (48 dp on Android).
- One series per chart, in ink or in the app's colour. Apps are told apart by logo and name, never by colour alone.
- Navigation: floating dock (Aktivitas, Pengguna, Pengumuman, Riwayat, Situs); app switcher on top filters every screen;
  the bell opens Peringatan, the B opens Pengaturan.
- One Dialog (a sheet from below on a phone), one Field, one switch, one segment control. Every action on a person or business
  uses the same dialog: one plain line, the typed name where it is needed, the code, one button that names the result.
- Details of an app: numbers that can be pressed share one chart of 30 bars below them; shares are thin bars on `soft`; what
  needs a look is a list whose rows lead to the businesses behind the number, calm and without a link at 0. All short names of
  the numbers are in `apps/hq/src/lib/details.ts`; one it does not know keeps the words of the app.
- A business opens in a panel 560 wide with Ringkas and Riwayat. Filter, tab and page are in the address; a filter that comes
  from such a list is a chip that can be taken off.
- Three outcomes, not two: done, refused, and **unknown** (dashed mark) when the app gave no answer.
- Lists show 20 rows a page. The preview of an announcement is the entry in the app's inbox, from 1024 px on.
- A number that does not run to today says its day ("sampai 28 Des"). No data is `–`, never 0.
- Where these differ from `design/dasbor.fig`, this list is newer.

### Android only
- Wide layout from 768 dp; from 840 dp the open row stays beside its list. Without an open row the list keeps the full width.
- Every panel is 480 dp wide, a business too: beside its list there is no room for the 560 of the web.
- The app keeps its last answers for days, so numbers that could not be renewed say from when they are, with the day when it
  is not today. The details of an app say it for themselves, because they are a read of their own.
- Widgets: the week with its line, state of the apps, unread stories. Their words are drawn, because a launcher has no Geist.
  Status says "Dicek 20.43", since a widget cannot count minutes. Data older than an hour shows its time and no longer claims
  that all is running. With no unread story the ember widget turns calm. Widgets follow the phone's dark mode.
- A newer version is one soft pill above the hero of the first page, one row in the settings and one notification, never a
  dialog. Its page has one button that says where the update stands; an error stands below it and names what still works.
- Notifications use the system's own template with the app's logo and at most two buttons.

## Words
Casual Indonesian: "saya" for Badry, "kamu" for the visitor. Buttons name the result. English is written for its reader,
not translated word by word. No invented numbers, quotes or clients anywhere, sample data in the drawings is only sample data.
