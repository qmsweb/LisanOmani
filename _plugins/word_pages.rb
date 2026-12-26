# مولّد صفحات المفردات: لكل مفردة صفحة على /word/<id>/ بعنوان ووصف مهيّأين للبحث،
# مع أمثال وردت فيها المفردة ومفردات من المنطقة نفسها (روابط داخلية ومحتوى أعمق).
require 'digest'

module MahkiOman
  class WordPages < Jekyll::Generator
    safe true
    priority :low

    LETTERS = {
      'ا' => ['alef', 'الألف'], 'ب' => ['ba', 'الباء'], 'ت' => ['ta', 'التاء'], 'ث' => ['tha', 'الثاء'],
      'ج' => ['jim', 'الجيم'], 'ح' => ['ha', 'الحاء'], 'خ' => ['kha', 'الخاء'], 'د' => ['dal', 'الدال'],
      'ذ' => ['dhal', 'الذال'], 'ر' => ['ra', 'الراء'], 'ز' => ['zay', 'الزاي'], 'س' => ['sin', 'السين'],
      'ش' => ['shin', 'الشين'], 'ص' => ['sad', 'الصاد'], 'ض' => ['dad', 'الضاد'], 'ط' => ['ta2', 'الطاء'],
      'ظ' => ['za', 'الظاء'], 'ع' => ['ayn', 'العين'], 'غ' => ['ghayn', 'الغين'], 'ف' => ['fa', 'الفاء'],
      'ق' => ['qaf', 'القاف'], 'ك' => ['kaf', 'الكاف'], 'ل' => ['lam', 'اللام'], 'م' => ['mim', 'الميم'],
      'ن' => ['nun', 'النون'], 'ه' => ['ha2', 'الهاء'], 'و' => ['waw', 'الواو'], 'ي' => ['ya', 'الياء']
    }.freeze

    MAX_PROVERBS = 6
    MAX_RELATED = 8

    def self.norm_text(text)
      map = { 'أ' => 'ا', 'إ' => 'ا', 'آ' => 'ا', 'ٱ' => 'ا', 'ؤ' => 'و', 'ئ' => 'ي', 'ى' => 'ي', 'ة' => 'ه', 'گ' => 'ق', 'چ' => 'ج', 'پ' => 'ب', 'ڤ' => 'ف' }
      s = text.to_s.gsub(/[\u064B-\u0652\u0670\u0640]/, '')
      s.each_char.map { |c| map[c] || c }.join
    end

    def self.tokens(text)
      norm_text(text).scan(/[\u0621-\u064A]+/).map { |t| t.start_with?('ال') && t.length > 3 ? t[2..] : t }
    end

    def self.letter_of(word)
      map = { 'أ' => 'ا', 'إ' => 'ا', 'آ' => 'ا', 'ٱ' => 'ا', 'ء' => 'ا', 'ؤ' => 'و', 'ئ' => 'ي', 'ى' => 'ي', 'ة' => 'ه' }
      w = word.to_s.strip
      w = w[2..] || w if w.start_with?('ال') && w.length >= 5
      ch = map[w[0].to_s] || w[0].to_s
      LETTERS.key?(ch) ? ch : nil
    end

    def generate(site)
      words = site.data['words'] || []
      sources = site.data['sources'] || {}
      proverbs = (site.data['proverbs'] || {})['entries'] || []
      base = site.config['url'].to_s.chomp('/')

      counts = Hash.new(0)
      words.each { |w| counts[w['word'].to_s] += 1 }

      # فهرس الأمثال: معرّف كل مثل ورموزه (بعد التطبيع وحذف «ال»).
      proverb_index = proverbs.map do |entry|
        text = entry['text'].to_s
        { 'id' => Digest::MD5.hexdigest(text)[0, 8], 'text' => text, 'tokens' => self.class.tokens(text).uniq }
      end

      by_region = Hash.new { |h, k| h[k] = [] }
      words.each { |w| by_region[w['region'].to_s] << w }

      words.each_with_index do |word, index|
        id = word['id'].to_s
        page = Jekyll::PageWithoutAFile.new(site, site.source, File.join('word', id), 'index.html')

        name = word['word'].to_s
        region = word['region'].to_s
        meaning = word['meaning'].to_s.strip
        origin = word['origin'].to_s.strip

        label = counts[name] > 1 && !region.empty? ? "#{name} (#{region})" : name
        page.data['title'] = "معنى كلمة #{label} باللهجة العمانية | #{site.config['title']}"

        desc = meaning.dup
        if desc.length > 110
          cut = desc[0, 110]
          cut = cut[0, (cut.rindex(' ') || 110)].rstrip
          desc = "#{cut}…"
        end
        parts = ["#{name}: #{desc}"]
        parts << "أصل #{origin}" unless origin.empty?
        parts << "لهجة #{region}" unless region.empty?
        page.data['description'] = parts.join(' — ')

        page.data['layout'] = 'word'
        page.data['nav'] = 'dialect'
        page.data['og_type'] = 'article'
        page.data['canonical'] = "#{base}/word/#{id}/"
        page.data['scripts'] = ['/assets/js/word.js']
        page.data['word'] = word
        page.data['source_info'] = sources[word['source']] || {}
        page.data['source_key'] = word['source']
        page.data['prev_word'] = index.positive? ? words[index - 1] : nil
        page.data['next_word'] = (index + 1 < words.length) ? words[index + 1] : nil

        ch = self.class.letter_of(name)
        if ch
          page.data['letter_slug'] = LETTERS[ch][0]
          page.data['letter_name'] = LETTERS[ch][1]
        end

        # أمثال وردت فيها المفردة
        wtokens = self.class.tokens(name)
        matched = []
        unless wtokens.empty?
          proverb_index.each do |p|
            break if matched.size >= MAX_PROVERBS
            matched << { 'id' => p['id'], 'text' => p['text'] } if (p['tokens'] & wtokens).any?
          end
        end
        page.data['proverbs'] = matched

        # مفردات من المنطقة نفسها (بترتيب ثابت، بلا نفس المدخل)
        related = (by_region[region] || []).reject { |w| w['id'].to_s == id }[0, MAX_RELATED]
        page.data['related'] = related.map do |w|
          { 'id' => w['id'].to_s, 'word' => w['word'].to_s, 'meaning' => w['meaning'].to_s }
        end

        site.pages << page
      end
    end
  end
end
