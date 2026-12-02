// DigiSmart School Website — Tamil (தமிழ்) version of the pages (Dec 2026)
// Fixed words of the website (menu, headings, buttons) are translated here, once, for every school.
// Each school's own text (About, facilities, admission steps …) is translated by AI in Grow and kept in
// school_sites.ta as { "English text": "தமிழ்" }; anything not translated stays in English.

const UI = {
  'Home': 'முகப்பு', 'About': 'எங்களைப் பற்றி', 'Academics': 'கல்வி முறை', 'Facilities': 'வசதிகள்', 'Admissions': 'சேர்க்கை',
  'Notices': 'அறிவிப்புகள்', 'Achievements': 'சாதனைகள்', 'Gallery': 'புகைப்படங்கள்', 'Contact': 'தொடர்புக்கு', 'Parent login': 'பெற்றோர் உள்நுழைவு',
  'Enquire': 'விசாரிக்க', 'Downloads': 'பதிவிறக்கங்கள்', 'Join our team': 'எங்களுடன் பணியாற்ற',
  'Admissions open': 'சேர்க்கை நடைபெறுகிறது', '✍️ Enquire for admission': '✍️ சேர்க்கைக்கு விசாரிக்க', '🏫 Book a school visit': '🏫 பள்ளியைப் பார்வையிட நேரம் பதிவு செய்ய',
  '📘 Curriculum': '📘 பாடத்திட்டம்', '🎒 Classes': '🎒 வகுப்புகள்', '🏫 Years of service': '🏫 சேவை ஆண்டுகள்', '🕘 School timings': '🕘 பள்ளி நேரம்',
  'About us': 'எங்களைப் பற்றி', 'Take a tour': 'பள்ளியைச் சுற்றிப் பாருங்கள்', 'See our school': 'எங்கள் பள்ளியைக் காணுங்கள்',
  'A message to parents': 'பெற்றோருக்கு ஒரு செய்தி', 'Our Vision': 'எங்கள் தொலைநோக்கு', 'Our Mission': 'எங்கள் இலக்கு', 'Our campus': 'எங்கள் வளாகம்',
  'See all facilities →': 'எல்லா வசதிகளையும் காண →', 'For parents': 'பெற்றோருக்கு', 'All notices →': 'எல்லா அறிவிப்புகளும் →', 'Coming up': 'வரவிருப்பவை',
  'Proud moments': 'பெருமைமிகு தருணங்கள்', 'See all achievements →': 'எல்லா சாதனைகளையும் காண →', 'From our families': 'எங்கள் குடும்பங்களிடமிருந்து',
  'What parents say': 'பெற்றோர் சொல்வது', 'Life at school': 'பள்ளி வாழ்க்கை', 'Our school in pictures': 'படங்களில் எங்கள் பள்ளி',
  "What's happening": 'பள்ளியில் நடப்பவை', 'Latest from school': 'பள்ளியின் புதிய செய்திகள்', 'School news': 'பள்ளிச் செய்தி',
  'Admissions are open': 'சேர்க்கை நடைபெறுகிறது',
  'Tell us a little about your child and we will call you back to arrange a school visit.': 'உங்கள் குழந்தையைப் பற்றிச் சிறிது சொல்லுங்கள் — பள்ளியைப் பார்வையிட நாங்களே உங்களை அழைக்கிறோம்.',
  '📋 How to join': '📋 சேர்வது எப்படி', 'Visit us': 'நேரில் வாருங்கள்', 'Address': 'முகவரி', 'Get directions →': 'வழி காண →', 'Phone': 'தொலைபேசி',
  'WhatsApp': 'வாட்ஸ்அப்', 'Chat with the school office': 'பள்ளி அலுவலகத்துடன் பேச', 'Email': 'மின்னஞ்சல்', 'School timings': 'பள்ளி நேரம்',
  'Parents of our students': 'எங்கள் மாணவர்களின் பெற்றோர்', 'Parent login — homework, notices, fees →': 'பெற்றோர் உள்நுழைவு — வீட்டுப்பாடம், அறிவிப்புகள், கட்டணம் →',
  'Website by': 'இணையதளம்:',
  'A look at our campus and what we offer every child.': 'எங்கள் வளாகமும், ஒவ்வொரு குழந்தைக்கும் நாங்கள் தருவதும்.',
  'Holidays, meetings, exams and events — the latest from school.': 'விடுமுறைகள், கூட்டங்கள், தேர்வுகள், நிகழ்வுகள் — பள்ளியின் புதிய அறிவிப்புகள்.',
  'Celebrating our children’s hard work.': 'எங்கள் குழந்தைகளின் உழைப்பைக் கொண்டாடுகிறோம்.',
  'Everything you need to know to join us.': 'எங்களுடன் சேர நீங்கள் தெரிந்துகொள்ள வேண்டியவை.',
  'How to join': 'சேர்வது எப்படி', '🎂 Age for each class': '🎂 ஒவ்வொரு வகுப்புக்கும் வயது', '📁 Documents to bring': '📁 கொண்டு வர வேண்டிய ஆவணங்கள்',
  'Questions parents ask': 'பெற்றோர் கேட்கும் கேள்விகள்', '📥 Admission form, book list and more:': '📥 சேர்க்கைப் படிவம், புத்தகப் பட்டியல் மற்றும் பல:',
  'Moments from school life — events, classes and celebrations.': 'பள்ளி வாழ்க்கையின் தருணங்கள் — நிகழ்வுகள், வகுப்புகள், கொண்டாட்டங்கள்.',
  'Teach, care and grow with us.': 'எங்களுடன் கற்பியுங்கள், அக்கறை காட்டுங்கள், வளருங்கள்.', 'Open positions': 'காலிப் பணியிடங்கள்',
  'Full-time': 'முழு நேரம்', 'Part-time': 'பகுதி நேரம்', 'Temporary': 'தற்காலிகம்', 'Qualification:': 'கல்வித் தகுதி:', 'Apply now': 'விண்ணப்பிக்க',
  'Apply': 'விண்ணப்பம்', 'Fill this in — the school will call you.': 'இதை நிரப்புங்கள் — பள்ளி உங்களை அழைக்கும்.', 'Applying for': 'விண்ணப்பிக்கும் பணி',
  'Any suitable post': 'பொருத்தமான எந்தப் பணியும்', 'Your name *': 'உங்கள் பெயர் *', 'Mobile number *': 'கைபேசி எண் *', 'Qualification': 'கல்வித் தகுதி',
  'Teaching experience': 'கற்பித்தல் அனுபவம்', 'Fresher': 'அனுபவம் இல்லை', 'Less than 2 years': '2 ஆண்டுகளுக்குக் குறைவு', '2 to 5 years': '2 முதல் 5 ஆண்டுகள்',
  'More than 5 years': '5 ஆண்டுகளுக்கு மேல்', 'Subjects / classes you can teach': 'நீங்கள் கற்பிக்கும் பாடங்கள் / வகுப்புகள்',
  'Anything else you want to tell us': 'வேறு ஏதேனும் சொல்ல விரும்பினால்',
  'Résumé (PDF, Word or photo — up to 5 MB, optional)': 'சுயவிவரம் (Resume) — PDF, Word அல்லது புகைப்படம், 5 MB வரை (விருப்பம்)',
  'Send application': 'விண்ணப்பத்தை அனுப்புக', 'Your details and résumé are seen only by the school.': 'உங்கள் விவரங்களைப் பள்ளி மட்டுமே பார்க்கும்.',
  'How we teach, what children learn, and how we share progress with parents.': 'நாங்கள் கற்பிக்கும் முறை, குழந்தைகள் கற்பவை, முன்னேற்றத்தைப் பெற்றோருடன் பகிரும் விதம்.',
  'Curriculum': 'பாடத்திட்டம்', 'Classes': 'வகுப்புகள்', 'How we teach': 'நாங்கள் கற்பிக்கும் முறை', 'What children learn': 'குழந்தைகள் கற்பவை',
  'How we check progress': 'முன்னேற்றத்தை அறியும் முறை', 'Beyond the classroom': 'வகுப்பறைக்கு அப்பால்',
  'Forms, lists and information for parents.': 'பெற்றோருக்கான படிவங்கள், பட்டியல்கள், தகவல்கள்.', 'Open ↗': 'திறக்க ↗',
  'Coming soon.': 'விரைவில்.', 'No notices right now.': 'தற்போது அறிவிப்புகள் இல்லை.', 'Earlier notices': 'முந்தைய அறிவிப்புகள்',
  'Photos coming soon.': 'புகைப்படங்கள் விரைவில்.', 'Notice': 'அறிவிப்பு', 'School activity': 'பள்ளி நிகழ்வு',
  'No open positions right now — you can still send us your details below, and we will contact you when a post opens.':
    'தற்போது காலிப் பணியிடங்கள் இல்லை — உங்கள் விவரங்களைக் கீழே அனுப்புங்கள்; பணியிடம் வரும்போது உங்களைத் தொடர்புகொள்வோம்.',
  'Principal': 'முதல்வர்', 'Correspondent': 'தாளாளர்', 'Chairman': 'தலைவர்', 'Head of School': 'பள்ளித் தலைவர்', 'Director': 'இயக்குநர்',
  // the apply form's messages (inside its script)
  'Please type a 10-digit mobile number.': '10 இலக்க கைபேசி எண்ணை உள்ளிடுங்கள்.', 'Sending…': 'அனுப்புகிறது…',
  'The résumé is larger than 5 MB.': 'சுயவிவரக் கோப்பு 5 MB-க்கு மேல் உள்ளது.', 'Please attach a PDF, Word file or photo.': 'PDF, Word கோப்பு அல்லது புகைப்படத்தை இணையுங்கள்.',
  'The résumé could not be uploaded. Please try a smaller file.': 'சுயவிவரத்தைப் பதிவேற்ற முடியவில்லை. சிறிய கோப்பை முயலுங்கள்.',
  '✅ Thank you! Your application has reached the school. They will call you if your profile suits.': '✅ நன்றி! உங்கள் விண்ணப்பம் பள்ளியைச் சென்றடைந்தது. பொருத்தமாக இருந்தால் பள்ளி உங்களை அழைக்கும்.'
};
const RANKS = { '1st': 'முதலிடம்', '2nd': 'இரண்டாமிடம்', '3rd': 'மூன்றாமிடம்' };

// Text shown with something added (names, years …)
function pattern(t) {
  let m;
  if ((m = t.match(/^Welcome to (.+)$/))) return m[1] + ' உங்களை அன்புடன் வரவேற்கிறது';
  if ((m = t.match(/^📞 Call (.+)$/))) return '📞 அழைக்க ' + m[1];
  if ((m = t.match(/^(\d+)\+ years · since (\d{4})$/))) return m[1] + '+ ஆண்டுகள் · ' + m[2] + ' முதல்';
  if ((m = t.match(/^Since (\d{4})$/))) return m[1] + ' முதல்';
  if ((m = t.match(/^From the (.+)$/))) return (UI[m[1]] || m[1]) + ' அவர்களின் செய்தி';
  if ((m = t.match(/^(Principal|Correspondent|Chairman|Head of School|Director), (.+)$/))) return UI[m[1]] + ', ' + m[2];
  if ((m = t.match(/^Class toppers — (.+)$/))) return 'வகுப்பில் முதலிடம் — ' + m[1];
  if ((m = t.match(/^Parent, Class (.+)$/))) return 'பெற்றோர், வகுப்பு ' + m[1];
  if ((m = t.match(/^Parent, (.+)$/))) return 'பெற்றோர், ' + m[1];
  if ((m = t.match(/^Class (\S+)$/))) return 'வகுப்பு ' + m[1];
  if ((m = t.match(/^(🥇|🥈|🥉) (1st|2nd|3rd)$/))) return m[1] + ' ' + RANKS[m[2]];
  if ((m = t.match(/^› (.+)$/))) return '› ' + (UI[m[1]] || m[1]);
  if ((m = t.match(/^Admissions open · (.+)$/))) return 'சேர்க்கை நடைபெறுகிறது · ' + m[1];
  if ((m = t.match(/^(.+) — (.+)$/)) && UI[m[1]]) return UI[m[1]] + ' — ' + m[2];       // page titles: "Gallery — School name"
  if ((m = t.match(/^Admissions (.+) — (.+)$/))) return 'சேர்க்கை ' + m[1] + ' — ' + m[2];
  return null;
}
function ui(t) { return UI[t] || pattern(t) || t; }

// Every text between tags, outside <script>/<style> and outside <!--notr-->…<!--/notr--> (the CBSE table stays in English)
function translateHtml(html) {
  return html.split(/(<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--notr-->[\s\S]*?<!--\/notr-->)/).map((part, i) => {
    if (i % 2) return part;
    return part.replace(/>([^<>]+)</g, (all, text) => {
      const t = text.trim();
      if (!t || !/[A-Za-z]/.test(t)) return all;
      const tr = ui(t);
      return tr === t ? all : '>' + text.replace(t, tr) + '<';
    });
  }).join('');
}

// The school's own text: whole-field lookups in its saved translations
function contentFn(map) {
  map = map && typeof map === 'object' ? map : {};
  return s => { if (typeof s !== 'string') return s; const k = s.trim(); return (k && map[k]) || s; };
}
// Every piece of school text that the Tamil version needs (for Grow's "Make Tamil version")
function collect(site, extra) {
  const out = [], add = s => { s = typeof s === 'string' ? s.trim() : ''; if (s && /[A-Za-z]/.test(s) && s.length <= 2500 && out.indexOf(s) === -1) out.push(s); };
  const A = x => Array.isArray(x) ? x : [];
  ['tagline', 'board', 'classes', 'timings', 'principal_msg', 'vision', 'mission'].forEach(k => add(site[k]));
  A(site.highlights).forEach(add);
  A(site.facilities).forEach(f => { add(f && f.title); add(f && f.text); });
  A(site.achievements).forEach(f => { add(f && f.title); add(f && f.text); });
  const ad = site.admissions || {}; if (ad.on) { add(ad.intro); A(ad.steps).forEach(add); A(ad.docs).forEach(add); A(ad.ages).forEach(x => { add(x && x.cls); add(x && x.age); }); A(ad.faqs).forEach(x => { add(x && x.q); add(x && x.a); }); }
  const ac = site.academics || {}; if (ac.on) { add(ac.intro); add(ac.assessment); A(ac.approach).forEach(x => { add(x && x.title); add(x && x.text); });
    A(ac.stages).forEach(x => { add(x && x.name); add(x && x.classes); add(x && x.subjects); }); A(ac.beyond).forEach(add); }
  const ca = site.careers || {}; if (ca.on) { add(ca.intro); A(ca.openings).forEach(x => { add(x && x.title); add(x && x.qualification); add(x && x.details); }); }
  const dl = site.downloads || {}; if (dl.on) A(dl.items).forEach(x => { add(x && x.title); add(x && x.note); });
  A(extra).forEach(add);
  return out;
}

module.exports = { UI, ui, translateHtml, contentFn, collect };
