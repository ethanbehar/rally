-- A public club directory for every school, and a hosted page for every club. RPI starts with every club in the
-- Union's public directory (union.rpi.edu/club-directory), each marked unclaimed until its officers claim it.
-- The sample clubs stay in the app but never appear on the public site.

alter table public.orgs add column unclaimed boolean not null default false;
alter table public.orgs add column source_url text check (char_length(source_url) <= 300);

do $$
declare sch uuid; r record; s text; n int;
begin
  select id into sch from public.schools where short_name = 'RPI' order by created_at limit 1;
  if sch is null then return; end if;
  for r in select * from (values
  ('Academic Affairs Committee (Senate)', 'academic-affairs-committee-senate', 'campus', 'club', '#ffd5d8', 'academic-affairs-committee-senate'),
  ('ACHA Men''s Ice Hockey', 'acha-mens-ice-hockey', 'sports', 'club', '#b9f0f9', 'acha-mens-ice-hockey'),
  ('ACM-W', 'acm-w', 'tech', 'club', '#FFF0C4', 'acm-w'),
  ('Active Minds', 'active-minds', 'service', 'club', '#DCE5D2', 'active-minds'),
  ('African Students Association', 'african-students-association', 'culture', 'club', '#e3d9f3', 'african-students-association'),
  ('Alianza Latina', 'alianza-latina', 'culture', 'club', '#EBD7C3', 'alianza-latina'),
  ('Alpha Chi Rho', 'alpha-chi-rho', 'greek', 'greek', '#f7d3e0', 'alpha-chi-rho'),
  ('Alpha Delta Phi Society', 'alpha-delta-phi-society', 'greek', 'greek', '#c4e1ea', 'alpha-delta-phi-society'),
  ('Alpha Epsilon Delta Pre-Health Honor Society', 'alpha-epsilon-delta-pre-health-honor-society', 'career', 'club', '#ffd5d8', 'alpha-epsilon-delta-pre-health-honor-society'),
  ('Alpha Epsilon Pi', 'alpha-epsilon-pi', 'greek', 'greek', '#b9f0f9', 'alpha-epsilon-pi'),
  ('Alpha Gamma Delta', 'alpha-gamma-delta', 'greek', 'greek', '#FFF0C4', 'alpha-gamma-delta'),
  ('Alpha Omega Epsilon', 'alpha-omega-epsilon', 'greek', 'greek', '#DCE5D2', 'alpha-omega-epsilon'),
  ('Alpha Phi', 'alpha-phi', 'greek', 'greek', '#e3d9f3', 'alpha-phi'),
  ('Alpha Phi Omega', 'alpha-phi-omega', 'interest', 'club', '#EBD7C3', 'alpha-phi-omega'),
  ('American Institute of Chemical Engineers', 'american-institute-of-chemical-engineers', 'career', 'club', '#f7d3e0', 'american-institute-of-chemical-engineers'),
  ('American Nuclear Society (ANS)', 'american-nuclear-society-ans', 'career', 'club', '#c4e1ea', 'american-nuclear-society-ans'),
  ('Art Club', 'art-club', 'arts', 'club', '#ffd5d8', 'art-club'),
  ('Autism at Rensselaer Club', 'autism-at-rensselaer-club', 'service', 'club', '#b9f0f9', 'autism-at-rensselaer-club'),
  ('Badminton Club', 'badminton-club', 'sports', 'club', '#FFF0C4', 'badminton-club'),
  ('Bangladesh Student Association (BDSA)', 'bangladesh-student-association-bdsa', 'culture', 'club', '#DCE5D2', 'bangladesh-student-association-bdsa'),
  ('Business Operations Committee', 'business-operations-comittee', 'campus', 'club', '#e3d9f3', 'business-operations-comittee'),
  ('Bwenzi', 'bwenzi', 'culture', 'club', '#EBD7C3', 'bwenzi'),
  ('Cheer Team', 'rpi-cheer-team', 'sports', 'club', '#f7d3e0', 'rpi-cheer-team'),
  ('Chinese American Students Association', 'chinese-american-students-association', 'culture', 'club', '#c4e1ea', 'chinese-american-students-association'),
  ('Chinese Students and Scholars Association', 'chinese-students-and-scholars-association', 'culture', 'club', '#ffd5d8', 'chinese-students-and-scholars-association'),
  ('Club Baseball', 'club-baseball', 'sports', 'club', '#b9f0f9', 'club-baseball'),
  ('Club Operations Committee', 'club-operations-committee', 'campus', 'club', '#FFF0C4', 'club-operations-committee'),
  ('Club Racquetball', 'club-racquetball', 'sports', 'club', '#DCE5D2', 'club-racquetball'),
  ('Club Softball', 'club-softball', 'sports', 'club', '#e3d9f3', 'club-softball'),
  ('Code Red', 'code-red', 'tech', 'club', '#EBD7C3', 'code-red'),
  ('Coding&&Community', 'codingcommunity', 'tech', 'club', '#f7d3e0', 'codingcommunity'),
  ('Colleges Against Cancer', 'colleges-against-cancer', 'service', 'club', '#c4e1ea', 'colleges-against-cancer'),
  ('Comma, Creative Writing Club', 'comma-creative-writing-club', 'arts', 'club', '#ffd5d8', 'comma-creative-writing-club'),
  ('Cru RPI', 'cru-rpi', 'culture', 'club', '#b9f0f9', 'cru-rpi'),
  ('CubicSix', 'cubicsix', 'tech', 'club', '#FFF0C4', 'cubicsix'),
  ('Culinary Club', 'culinary-club', 'interest', 'club', '#DCE5D2', 'culinary-club'),
  ('Dance Dance Revolution', 'dance-dance-revolution', 'arts', 'club', '#e3d9f3', 'dance-dance-revolution'),
  ('Delta Kappa Epsilon', 'delta-kappa-epsilon', 'greek', 'greek', '#EBD7C3', 'delta-kappa-epsilon'),
  ('Delta Tau Delta', 'delta-tau-delta', 'greek', 'greek', '#f7d3e0', 'delta-tau-delta'),
  ('Design Build Fly', 'design-build-fly', 'tech', 'club', '#c4e1ea', 'design-build-fly'),
  ('Design for America', 'design-for-america', 'tech', 'club', '#ffd5d8', 'design-for-america'),
  ('Duly Noted A Cappella', 'duly-noted-a-cappella', 'arts', 'club', '#b9f0f9', 'duly-noted-a-cappella'),
  ('Dungeons & Dragons Club', 'dungeons-dragons-club', 'games', 'club', '#FFF0C4', 'dungeons-dragons-club'),
  ('Embedded Hardware Club', 'embedded-hardware-club', 'tech', 'club', '#DCE5D2', 'embedded-hardware-club'),
  ('Engineering Ambassadors', 'engineering-ambassadors', 'career', 'club', '#e3d9f3', 'engineering-ambassadors'),
  ('Engineers for a Sustainable World', 'engineers-for-a-sustainable-world', 'career', 'club', '#EBD7C3', 'engineers-for-a-sustainable-world'),
  ('Engineers Without Borders', 'engineers-without-borders', 'career', 'club', '#f7d3e0', 'engineers-without-borders'),
  ('Equestrian Team', 'equestrian-team', 'sports', 'club', '#c4e1ea', 'equestrian-team'),
  ('Executive Board', 'executive-board', 'campus', 'club', '#ffd5d8', 'executive-board'),
  ('Fighting Game Club', 'fgc', 'games', 'club', '#b9f0f9', 'fgc'),
  ('Figure Skating Club', 'figure-skating-club', 'sports', 'club', '#FFF0C4', 'figure-skating-club'),
  ('Flying Pig Society', 'flying-pig-society', 'arts', 'club', '#DCE5D2', 'flying-pig-society'),
  ('Food Recovery Network', 'food-recovery-network', 'service', 'club', '#e3d9f3', 'food-recovery-network'),
  ('Foreign Language Club', 'foreign-language-club', 'culture', 'club', '#EBD7C3', 'foreign-language-club'),
  ('Gajjde Sher (RPI Bhangra)', 'gajjde-sher-rpi-bhangra', 'arts', 'club', '#f7d3e0', 'gajjde-sher-rpi-bhangra'),
  ('Game Development Club', 'game-development-club', 'games', 'club', '#c4e1ea', 'game-development-club'),
  ('German Longsword', 'german-longsword', 'sports', 'club', '#ffd5d8', 'german-longsword'),
  ('Girls Who Code', 'girls-who-code', 'tech', 'club', '#b9f0f9', 'girls-who-code'),
  ('Global Medical Brigades', 'global-medical-brigades2', 'service', 'club', '#FFF0C4', 'global-medical-brigades2'),
  ('GZ Basement', 'gz-basement', 'interest', 'club', '#DCE5D2', 'gz-basement'),
  ('HackRPI', 'hackrpi', 'tech', 'club', '#e3d9f3', 'hackrpi'),
  ('Hong Kong Students Association', 'hong-kong-students-association', 'culture', 'club', '#EBD7C3', 'hong-kong-students-association'),
  ('Indian Students Association', 'indian-students-association', 'culture', 'club', '#f7d3e0', 'indian-students-association'),
  ('Interfraternity Council (IFC)', 'interfraternity-council-ifc', 'greek', 'greek', '#c4e1ea', 'interfraternity-council-ifc'),
  ('Jazz at Rensselaer', '8th-street-swing-band-jazz-at-rensselaer', 'arts', 'club', '#ffd5d8', '8th-street-swing-band-jazz-at-rensselaer'),
  ('Judo Club', 'judo-club', 'sports', 'club', '#b9f0f9', 'judo-club'),
  ('Korean Student Association', 'korean-student-association', 'culture', 'club', '#FFF0C4', 'korean-student-association'),
  ('Leadership Educators Advising Peers (LEAP)', 'leadership-educators-advising-peers-leap', 'campus', 'club', '#DCE5D2', 'leadership-educators-advising-peers-leap'),
  ('League of Legends', 'league-of-legends', 'games', 'club', '#e3d9f3', 'league-of-legends'),
  ('Magic: The Gathering Club', 'magic-the-gathering-club', 'games', 'club', '#EBD7C3', 'magic-the-gathering-club'),
  ('Material Advantage', 'material-advantage', 'career', 'club', '#f7d3e0', 'material-advantage'),
  ('Men''s Club Lacrosse', 'mens-club-lacrosse', 'sports', 'club', '#c4e1ea', 'mens-club-lacrosse'),
  ('Men''s Club Soccer', 'mens-club-soccer', 'sports', 'club', '#ffd5d8', 'mens-club-soccer'),
  ('Model Railroad Society', 'model-railroad-society', 'interest', 'club', '#b9f0f9', 'model-railroad-society'),
  ('National Organization of Minority Architecture Students', 'national-organization-of-minority-architecture-students', 'culture', 'club', '#FFF0C4', 'national-organization-of-minority-architecture-students'),
  ('National Society of Black Engineers', 'national-society-of-black-engineers', 'career', 'club', '#DCE5D2', 'national-society-of-black-engineers'),
  ('Nikkei Student Union', 'nikkei-student-union', 'culture', 'club', '#e3d9f3', 'nikkei-student-union'),
  ('Outing Club', 'outing-club', 'sports', 'club', '#EBD7C3', 'outing-club'),
  ('Panhellenic Council', 'panhellenic-council', 'greek', 'greek', '#f7d3e0', 'panhellenic-council'),
  ('Partial Credit A Cappella', 'partial-credit-a-cappella', 'arts', 'club', '#c4e1ea', 'partial-credit-a-cappella'),
  ('Pep Band', 'pep-band', 'arts', 'club', '#ffd5d8', 'pep-band'),
  ('Phalanx', 'phalanx', 'arts', 'club', '#b9f0f9', 'phalanx'),
  ('Phi Lambda Upsilon Chemistry Honors Society', 'phi-lambda-upsilon-chemistry-honors-society', 'career', 'club', '#FFF0C4', 'phi-lambda-upsilon-chemistry-honors-society'),
  ('Philippine American League (PAL)', 'philippine-american-league-pal', 'culture', 'club', '#DCE5D2', 'philippine-american-league-pal'),
  ('Phi Mu Delta', 'phi-mu-delta', 'greek', 'greek', '#e3d9f3', 'phi-mu-delta'),
  ('Photo Club', 'rpi-photo-club', 'arts', 'club', '#EBD7C3', 'rpi-photo-club'),
  ('Pi Beta Phi', 'pi-beta-phi', 'greek', 'greek', '#f7d3e0', 'pi-beta-phi'),
  ('Pi Delta Psi', 'pi-delta-psi', 'greek', 'greek', '#c4e1ea', 'pi-delta-psi'),
  ('Pi Kappa Alpha', 'pi-kappa-alpha', 'greek', 'greek', '#ffd5d8', 'pi-kappa-alpha'),
  ('Pi Lambda Phi', 'pi-lambda-phi', 'greek', 'greek', '#b9f0f9', 'pi-lambda-phi'),
  ('Psi Upsilon', 'psi-upsilon', 'greek', 'greek', '#FFF0C4', 'psi-upsilon'),
  ('Quadball', 'quadball', 'sports', 'club', '#DCE5D2', 'quadball'),
  ('Red & White', 'red-white', 'interest', 'club', '#e3d9f3', 'red-white'),
  ('Red Zone', 'red-zone', 'service', 'club', '#EBD7C3', 'red-zone'),
  ('Rensselaer Astrophysical Society (RAS)', 'rensselaer-astrophysical-society-ras', 'career', 'club', '#f7d3e0', 'rensselaer-astrophysical-society-ras'),
  ('Rensselaer Chemistry Society', 'rensselaer-chemistry-society', 'career', 'club', '#c4e1ea', 'rensselaer-chemistry-society'),
  ('Rensselaer Christian Association', 'rca', 'culture', 'club', '#ffd5d8', 'RCA'),
  ('Rensselaer Crew Club', 'rensselaer-crew-club', 'sports', 'club', '#b9f0f9', 'rensselaer-crew-club'),
  ('Rensselaer Economics Club', 'rensselaer-economics-club', 'career', 'club', '#FFF0C4', 'rensselaer-economics-club'),
  ('Rensselaer Electric Vehicle', 'rensselaer-electric-vehicle', 'tech', 'club', '#DCE5D2', 'rensselaer-electric-vehicle'),
  ('Rensselaer Formula Hybrid', 'rensselaer-formula-hybrid', 'tech', 'club', '#e3d9f3', 'rensselaer-formula-hybrid'),
  ('Rensselaer Music Association', 'rensselaer-music-association', 'arts', 'club', '#EBD7C3', 'rensselaer-music-association'),
  ('Rensselaer Outing Club', 'rensselaer-outing-club', 'sports', 'club', '#f7d3e0', 'rensselaer-outing-club'),
  ('Rensselaer Pokémon Organization', 'rensselaer-pokemon-organization', 'games', 'club', '#c4e1ea', 'rensselaer-pok%C3%A9mon-organization'),
  ('Rensselaer Pride Alliance', 'rensselaer-pride-alliance', 'culture', 'club', '#ffd5d8', 'rensselaer-pride-alliance'),
  ('Rensselaer Rocket Society', 'rensselaer-rocket-society', 'tech', 'club', '#b9f0f9', 'rensselaer-rocket-society'),
  ('Rensselaer Running Club', 'rensselaer-running-club', 'sports', 'club', '#FFF0C4', 'rensselaer-running-club'),
  ('Rensselaer Student Auto Shop', 'rensselaer-student-auto-shop', 'tech', 'club', '#DCE5D2', 'rensselaer-student-auto-shop'),
  ('Rensselyrics', 'rensselyrics', 'arts', 'club', '#e3d9f3', 'rensselyrics'),
  ('Rifle Club', 'rifle-club', 'sports', 'club', '#EBD7C3', 'rifle-club'),
  ('RPI Amateur Radio W2SZ', 'rpi-amateur-radio-w2sz', 'tech', 'club', '#f7d3e0', 'rpi-amateur-radio-w2sz'),
  ('RPI Ambulance', 'rpi-ambulance', 'service', 'club', '#c4e1ea', 'rpi-ambulance'),
  ('RPI Archery', 'rpi-archery', 'sports', 'club', '#ffd5d8', 'rpi-archery'),
  ('RPI Ballroom Dance', 'rpi-ballroom-dance', 'arts', 'club', '#b9f0f9', 'rpi-ballroom-dance'),
  ('RPI Biomedical Engineering Society', 'rpi-biomedical-engineering-society', 'career', 'club', '#FFF0C4', 'rpi-biomedical-engineering-society'),
  ('RPI Boxing Club', 'rpi-boxing-club', 'sports', 'club', '#DCE5D2', 'rpi-boxing-club'),
  ('RPI ChemE Car', 'rpi-cheme-car', 'tech', 'club', '#e3d9f3', 'rpi-cheme-car'),
  ('RPI Christian Students on Campus', 'rpi-christian-students-on-campus', 'culture', 'club', '#EBD7C3', 'rpi-christian-students-on-campus'),
  ('RPI Circle K', 'rpi-circle-k', 'service', 'club', '#f7d3e0', 'rpi-circle-k'),
  ('RPI Club Swim', 'rpi-club-swim', 'sports', 'club', '#c4e1ea', 'rpi-club-swim'),
  ('RPI Club Tennis', 'rpi-club-tennis', 'sports', 'club', '#ffd5d8', 'rpi-club-tennis'),
  ('RPI Club Volleyball', 'rpi-club-volleyball', 'sports', 'club', '#b9f0f9', 'rpi-club-volleyball'),
  ('RPI Curling', 'rpi-curling', 'sports', 'club', '#FFF0C4', 'rpi-curling'),
  ('RPI Cycling', 'rpi-cycling', 'sports', 'club', '#DCE5D2', 'rpi-cycling'),
  ('RPI Dance Club', 'rpi-dance-club', 'arts', 'club', '#e3d9f3', 'rpi-dance-club'),
  ('RPI Dance Team', 'rpi-dance-team', 'sports', 'club', '#EBD7C3', 'rpi-dance-team'),
  ('RPI Disc Golf Club', 'disc-golf-club', 'sports', 'club', '#f7d3e0', 'disc-golf-club'),
  ('RPI Drone Club', 'rpi-drone-club', 'tech', 'club', '#c4e1ea', 'rpi-drone-club'),
  ('RPI Fencing Club', 'rpi-fencing-club', 'sports', 'club', '#ffd5d8', 'rpi-fencing-club'),
  ('RPI Fishing Club', 'rpi-fishing-club', 'sports', 'club', '#b9f0f9', 'rpi-fishing-club'),
  ('RPI Flute Choir', 'rpi-flute-choir', 'arts', 'club', '#FFF0C4', 'rpi-flute-choir'),
  ('RPI Flying Club', 'rpi-flying-club', 'interest', 'club', '#DCE5D2', 'rpi-flying-club'),
  ('RPIgnite', 'rpignite', 'career', 'club', '#e3d9f3', 'rpignite'),
  ('RPI Habitat for Humanity', 'rpi-habitat-for-humanity', 'service', 'club', '#EBD7C3', 'rpi-habitat-for-humanity'),
  ('RPI Humans vs Zombies', 'humans-vs-zombies', 'games', 'club', '#f7d3e0', 'humans-vs-zombies'),
  ('RPI Juggling and Unicycling', 'rpi-juggling-and-unicycling', 'sports', 'club', '#c4e1ea', 'rpi-juggling-and-unicycling'),
  ('RPI Knights of Columbus', 'rpi-knights-of-columbus', 'culture', 'club', '#ffd5d8', 'rpi-knights-of-columbus'),
  ('RPI League of Legends Club', 'rpi-league-of-legends-club', 'games', 'club', '#b9f0f9', 'rpi-league-of-legends-club'),
  ('RPI Meitokukan Kendo Dojo', 'rpi-meitokukan-kendo-dojo', 'sports', 'club', '#FFF0C4', 'rpi-meitokukan-kendo-dojo'),
  ('RPI Raaga', 'raaga', 'arts', 'club', '#DCE5D2', 'raaga'),
  ('RPI Robotics Club', 'robotics', 'tech', 'club', '#e3d9f3', 'robotics'),
  ('RPI Rounak', 'rpi-rounak', 'arts', 'club', '#EBD7C3', 'rpi-rounak'),
  ('RPI Rudras', 'rpi-rudras', 'arts', 'club', '#f7d3e0', 'rpi-rudras'),
  ('RPI-Sage Hillel', 'rpi-sage-hillel', 'culture', 'club', '#c4e1ea', 'rpi-sage-hillel'),
  ('RPISEC', 'rpisec', 'tech', 'club', '#ffd5d8', 'rpisec'),
  ('RPI Society of Women Engineers', 'rpi-society-of-women-engineers', 'career', 'club', '#b9f0f9', 'rpi-society-of-women-engineers'),
  ('RPI Student Veterans of America', 'rpi-student-veterans-of-america', 'culture', 'club', '#FFF0C4', 'rpi-student-veterans-of-america'),
  ('RPI Sunrise Movement', 'sunrise-movement', 'service', 'club', '#DCE5D2', 'sunrise-movement'),
  ('RPI Tae Kwon Do Club', 'rpi-tae-kwon-do-club', 'sports', 'club', '#e3d9f3', 'rpi-tae-kwon-do-club'),
  ('RPI TV', 'rpi-tv', 'arts', 'club', '#EBD7C3', 'rpi-tv'),
  ('RPI Water Polo', 'water-polo', 'sports', 'club', '#f7d3e0', 'water-polo'),
  ('RPI Women''s Club Soccer', 'rpi-womens-club-soccer', 'sports', 'club', '#c4e1ea', 'rpi-womens-club-soccer'),
  ('RPI Wrestling', 'rpi-wrestling', 'sports', 'club', '#ffd5d8', 'rpi-wrestling'),
  ('Rpop', 'rpop', 'arts', 'club', '#b9f0f9', 'rpop'),
  ('Rugby', 'rpi-rugby', 'sports', 'club', '#FFF0C4', 'rpi-rugby'),
  ('Science Ambassadors', 'science-ambassadors', 'career', 'club', '#DCE5D2', 'science-ambassadors'),
  ('Science Fiction and Anime', 'science-fiction-and-anime', 'games', 'club', '#e3d9f3', 'science-fiction-and-anime'),
  ('Sheer Idiocy', 'sheer-idiocy', 'arts', 'club', '#EBD7C3', 'sheer-idiocy'),
  ('She''s the First', 'shes-the-first', 'service', 'club', '#f7d3e0', 'shes-the-first'),
  ('Sigma Alpha Epsilon', 'sigma-alpha-epsilon', 'greek', 'greek', '#c4e1ea', 'sigma-alpha-epsilon'),
  ('Sigma Delta Sorority', 'sigma-delta-sorority', 'greek', 'greek', '#ffd5d8', 'sigma-delta-sorority'),
  ('Sigma Phi Epsilon', 'sigma-phi-epsilon', 'greek', 'greek', '#b9f0f9', 'sigma-phi-epsilon'),
  ('Ski and Snowboard Club', 'rpi-ski-and-snowboard-club', 'sports', 'club', '#FFF0C4', 'rpi-ski-and-snowboard-club'),
  ('Ski Team', 'ski-team', 'sports', 'club', '#DCE5D2', 'ski-team'),
  ('Smart Lighting Sustainability Club', 'smart-lighting-sustainability-club', 'career', 'club', '#e3d9f3', 'smart-lighting-sustainability-club'),
  ('Society of Asian Scientists and Engineers', 'society-of-asian-scientists-and-engineers', 'career', 'club', '#EBD7C3', 'society-of-asian-scientists-and-engineers'),
  ('Society of Hispanic Professional Engineers (SHPE)', 'society-of-hispanic-professional-engineers-shpe', 'career', 'club', '#f7d3e0', 'society-of-hispanic-professional-engineers-shpe'),
  ('Society of Manufacturing Engineers', 'society-of-manufacturing-engineers', 'career', 'club', '#c4e1ea', 'society-of-manufacturing-engineers'),
  ('Society of Physics Students', 'society-of-physics-students-2', 'career', 'club', '#ffd5d8', 'society-of-physics-students-2'),
  ('Society of Plastics Engineers', 'society-of-plastics-engineers', 'career', 'club', '#b9f0f9', 'society-of-plastics-engineers'),
  ('Sole Survivors', 'sole-survivors', 'interest', 'club', '#FFF0C4', 'sole-survivors'),
  ('Spaceflight Society', 'rpi-spaceflight-society', 'tech', 'club', '#DCE5D2', 'rpi-spaceflight-society'),
  ('Spikeball Club', 'spikeball-club', 'sports', 'club', '#e3d9f3', 'spikeball-club'),
  ('Student Government Communications Committee', 'student-government-communications-committee', 'campus', 'club', '#EBD7C3', 'student-government-communications-committee'),
  ('Student Life Committee', 'student-life-committee', 'campus', 'club', '#f7d3e0', 'student-life-committee'),
  ('Student Senate', 'student-senate', 'campus', 'club', '#c4e1ea', 'student-senate'),
  ('Super Smash Bros Club', 'super-smash-bros-club', 'games', 'club', '#ffd5d8', 'super-smash-bros-club'),
  ('Tau Epsilon Phi', 'tau-epsilon-phi', 'greek', 'greek', '#b9f0f9', 'tau-epsilon-phi'),
  ('TeamRPI Esports', 'teamrpi-esports', 'games', 'club', '#FFF0C4', 'teamrpi-esports'),
  ('Phi Iota Alpha (Alpha Chapter)', 'the-alpha-chapter-of-phi-iota-alpha-fraternity-inc', 'greek', 'greek', '#DCE5D2', 'the-alpha-chapter-of-phi-iota-alpha-fraternity-inc'),
  ('The Forge', 'the-forge', 'tech', 'club', '#e3d9f3', 'the-forge'),
  ('The Polytechnic', 'the-polytechnic', 'media', 'club', '#EBD7C3', 'the-polytechnic'),
  ('The RPI Players', 'the-rpi-players', 'arts', 'club', '#f7d3e0', 'the-rpi-players'),
  ('The Rusty Pipes', 'the-rusty-pipes', 'arts', 'club', '#c4e1ea', 'the-rusty-pipes'),
  ('Women at Rensselaer Mentor Program', 'women-at-rensselaer-mentor-program', 'career', 'club', '#ffd5d8', 'women-at-rensselaer-mentor-program'),
  ('Ultimate Frisbee', 'ultimate-frisbee', 'sports', 'club', '#b9f0f9', 'ultimate-frisbee'),
  ('Union Show Techs', 'union-show-techs', 'campus', 'club', '#FFF0C4', 'union-show-techs'),
  ('UPAC Cinema', 'upac-cinema', 'campus', 'club', '#DCE5D2', 'upac-cinema'),
  ('UPAC Comedy', 'upac-comedy', 'campus', 'club', '#e3d9f3', 'upac-comedy'),
  ('UPAC Concerts', 'upac-concerts', 'campus', 'club', '#EBD7C3', 'upac-concerts'),
  ('UPAC General', 'upac-general', 'campus', 'club', '#f7d3e0', 'upac-general'),
  ('Web Technologies Group', 'web-technologies-group', 'tech', 'club', '#c4e1ea', 'web-technologies-group'),
  ('Weightlifting', 'weightlifting', 'sports', 'club', '#ffd5d8', 'weightlifting'),
  ('Winter Carnival', 'winter-carnival', 'campus', 'club', '#b9f0f9', 'winter-carnival'),
  ('Women In Business', 'women-in-business', 'career', 'club', '#FFF0C4', 'women-in-business'),
  ('Women in Nuclear', 'women-in-nuclear', 'career', 'club', '#DCE5D2', 'women-in-nuclear'),
  ('Women''s Club Basketball', 'womens-club-basketball-wcbb', 'sports', 'club', '#e3d9f3', 'womens-club-basketball-wcbb'),
  ('WRPI', 'wrpi', 'arts', 'club', '#EBD7C3', 'wrpi')
  ) as v(name, slug, category, kind, color, union_slug) loop
    if exists (select 1 from public.orgs o where o.school_id = sch and lower(o.name) = lower(r.name) and o.slug not like 'demo-%') then continue; end if;
    s := r.slug; n := 1;
    while exists (select 1 from public.orgs o where o.school_id = sch and o.slug = s) loop n := n + 1; s := r.slug || '-' || n; end loop;
    insert into public.orgs (school_id, name, slug, initials, category, kind, color, join_policy, listed, status, unclaimed, source_url, created_at)
      values (sch, r.name, s,
              upper(left(regexp_replace(r.name, '[^A-Za-z0-9 ]', '', 'g'), 1)) || upper(coalesce(left(split_part(regexp_replace(r.name, '[^A-Za-z0-9 ]', '', 'g'), ' ', 2), 1), '')),
              r.category, r.kind::public.org_kind, r.color, 'open', true, 'active', true,
              'https://union.rpi.edu/club-directory/' || r.union_slug, timestamptz '2026-09-01');
  end loop;
end $$;

-- a claimed club stops being "unclaimed"
create or replace function public.org_member_claims() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role in ('owner', 'officer') then update public.orgs set unclaimed = false where id = new.org_id and unclaimed; end if;
  return new;
end $$;
drop trigger if exists org_members_claim on public.org_members;
create trigger org_members_claim after insert or update of role on public.org_members for each row execute function public.org_member_claims();

-- the directory: every listed club at a school, A to Z (no sample clubs)
create or replace function public.public_club_directory(short text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('school', jsonb_build_object('short', s.short_name, 'name', s.name, 'city', s.city),
    'clubs', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'slug', o.slug, 'name', o.name, 'tagline', o.tagline, 'category', o.category, 'kind', o.kind,
        'logo_path', o.logo_path, 'color', o.color, 'unclaimed', o.unclaimed,
        'members', (select count(*) from public.org_members m where m.org_id = o.id and m.status = 'active')) order by lower(o.name))
      from public.orgs o where o.school_id = s.id and o.status = 'active' and o.listed and o.slug not like 'demo-%'), '[]'::jsonb))
  from public.schools s where lower(s.short_name) = lower(short)
$$;

-- one club's public page: what its officers designed (banner, about, button, links, video, gallery) and what's coming up
create or replace function public.public_club(short text, club text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', o.id, 'slug', o.slug, 'name', o.name, 'tagline', o.tagline, 'about', o.about, 'category', o.category, 'kind', o.kind,
    'logo_path', o.logo_path, 'color', o.color, 'unclaimed', o.unclaimed, 'source_url', o.source_url, 'page', coalesce(o.page, '{}'::jsonb),
    'school', s.short_name, 'school_name', s.name, 'city', s.city,
    'members', (select count(*) from public.org_members m where m.org_id = o.id and m.status = 'active'),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'location_name', e.location_name, 'cover_path', e.cover_path) order by e.starts_at)
       from (select * from public.events e where e.org_id = o.id and e.visibility = 'campus' and e.status in ('scheduled', 'live') and e.starts_at > now() - interval '3 hours'
               and (e.publish_at is null or e.publish_at <= now()) order by e.starts_at limit 8) e), '[]'::jsonb))
  from public.orgs o join public.schools s on s.id = o.school_id
  where lower(s.short_name) = lower(short) and o.slug = lower(club) and o.status = 'active' and o.listed and o.slug not like 'demo-%'
$$;

-- for building the website: every school and every listed club, so each gets its own page and a place in the sitemap
create or replace function public.public_site_index() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('short', s.short_name, 'name', s.name, 'city', s.city,
    'clubs', coalesce((select jsonb_agg(jsonb_build_object('slug', o.slug, 'name', o.name, 'tagline', o.tagline, 'about', left(o.about, 300), 'category', o.category, 'unclaimed', o.unclaimed) order by lower(o.name))
      from public.orgs o where o.school_id = s.id and o.status = 'active' and o.listed and o.slug not like 'demo-%'), '[]'::jsonb)) order by s.short_name), '[]'::jsonb)
  from public.schools s
$$;

-- the old /o/<id> links: which school and slug the club now lives at
create or replace function public.public_org_home(o uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('school', lower(s.short_name), 'slug', g.slug)
  from public.orgs g join public.schools s on s.id = g.school_id
  where g.id = o and g.status = 'active' and g.listed and g.slug not like 'demo-%'
$$;

grant execute on function public.public_club_directory(text), public.public_club(text, text), public.public_site_index(), public.public_org_home(uuid) to anon, authenticated;
