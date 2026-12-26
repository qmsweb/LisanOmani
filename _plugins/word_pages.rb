# يولّد صفحة مستقلة لكل مفردة في _data/words.yml على المسار /word/<id>/
module MahkiOman
  class WordPages < Jekyll::Generator
    safe true
    priority :low

    # ترتيب الحروف العربية القياسي + أسماء الصوامت اللاتينية لروابط فهرس الحروف.
    LETTERS = {
      'ا' => ['alef', 'الألف'], 'ب' => ['ba', 'الباء'], 'ت' => ['ta', 'التاء'], 'ث' => ['tha', 'الثاء'],
      'ج' => ['jim', 'الجيم'], 'ح' => ['ha', 'الحاء'], 'خ' => ['kha', 'الخاء'], 'د' => ['dal', 'الدال'],
      'ذ' => ['dhal', 'الذال'], 'ر' => ['ra', 'الراء'], 'ز' => ['zay', 'الزاي'], 'س' => ['sin', 'السين'],
      'ش' => ['shin', 'الشين'], 'ص' => ['sad', 'الصاد'], 'ض' => ['dad', 'الضاد'], 'ط' => ['ta2', 'الطاء'],
      'ظ' => ['za', 'الظاء'], 'ع' => ['ayn', 'العين'], 'غ' => ['ghayn', 'الغين'], 'ف' => ['fa', 'الفاء'],
      'ق' => ['qaf', 'القاف'], 'ك' => ['kaf', 'الكاف'], 'ل' => ['lam', 'اللام'], 'م' => ['mim', 'الميم'],
      'ن' => ['nun', 'النون'], 'ه' => ['ha2', 'الهاء'], 'و' => ['waw', 'الواو'], 'ي' => ['ya', 'الياء']
    }.freeze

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
      base = site.config['url'].to_s.chomp('/')

      counts = Hash.new(0)
      words.each { |w| counts[w['word'].to_s] += 1 }

      words.each_with_index do |word, index|
        id = word['id'].to_s
        page = Jekyll::PageWithoutAFile.new(site, site.source, File.join('word', id), 'index.html')

        name = word['word'].to_s
        region = word['region'].to_s
        meaning = word['meaning'].to_s.strip
        origin = word['origin'].to_s.strip

        # عناوين مكررة: إذا تكرر الاسم لمدخلين أضف المنطقة للتمييز.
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

        site.pages << page
      end
    end
  end
end
