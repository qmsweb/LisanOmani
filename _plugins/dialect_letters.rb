# فهرس أبجدي ثابت لصفحات المفردات (روابط داخلية يراها الزاحف) على /dialect/letters/
module MahkiOman
  class DialectLetters < Jekyll::Generator
    safe true
    priority :low

    LETTERS = [
      ['ا', 'alef', 'الألف'], ['ب', 'ba', 'الباء'], ['ت', 'ta', 'التاء'], ['ث', 'tha', 'الثاء'],
      ['ج', 'jim', 'الجيم'], ['ح', 'ha', 'الحاء'], ['خ', 'kha', 'الخاء'], ['د', 'dal', 'الدال'],
      ['ذ', 'dhal', 'الذال'], ['ر', 'ra', 'الراء'], ['ز', 'zay', 'الزاي'], ['س', 'sin', 'السين'],
      ['ش', 'shin', 'الشين'], ['ص', 'sad', 'الصاد'], ['ض', 'dad', 'الضاد'], ['ط', 'ta2', 'الطاء'],
      ['ظ', 'za', 'الظاء'], ['ع', 'ayn', 'العين'], ['غ', 'ghayn', 'الغين'], ['ف', 'fa', 'الفاء'],
      ['ق', 'qaf', 'القاف'], ['ك', 'kaf', 'الكاف'], ['ل', 'lam', 'اللام'], ['م', 'mim', 'الميم'],
      ['ن', 'nun', 'النون'], ['ه', 'ha2', 'الهاء'], ['و', 'waw', 'الواو'], ['ي', 'ya', 'الياء']
    ].freeze
    ORDER = LETTERS.each_with_index.map { |l, i| [l[0], i] }.to_h.freeze
    SLUG = LETTERS.each_with_object({}) { |l, h| h[l[0]] = l[1] }.freeze
    NAME = LETTERS.each_with_object({}) { |l, h| h[l[0]] = l[2] }.freeze

    def self.letter_of(word)
      map = { 'أ' => 'ا', 'إ' => 'ا', 'آ' => 'ا', 'ٱ' => 'ا', 'ء' => 'ا', 'ؤ' => 'و', 'ئ' => 'ي', 'ى' => 'ي', 'ة' => 'ه' }
      w = word.to_s.strip
      w = w[2..] || w if w.start_with?('ال') && w.length >= 5
      ch = map[w[0].to_s] || w[0].to_s
      ORDER.key?(ch) ? ch : nil
    end

    def generate(site)
      words = site.data['words'] || []
      sources = site.data['sources'] || {}
      base = site.config['url'].to_s.chomp('/')

      groups = Hash.new { |h, k| h[k] = [] }
      words.each do |w|
        ch = self.class.letter_of(w['word'])
        next unless ch
        groups[ch] << w
      end

      present = LETTERS.map(&:first).select { |ch| groups[ch].any? }

      # صفحة لكل حرف
      present.each do |ch|
        slug = SLUG[ch]
        name = NAME[ch]
        entries = groups[ch].sort_by { |w| [w['word'].to_s, w['id'].to_s] }.map do |w|
          {
            'id' => w['id'].to_s,
            'word' => w['word'].to_s,
            'meaning' => w['meaning'].to_s,
            'region' => w['region'].to_s,
            'source_label' => (sources[w['source']] || {})['short'].to_s
          }
        end

        page = Jekyll::PageWithoutAFile.new(site, site.source, File.join('dialect', 'letters', slug), 'index.html')
        page.data['layout'] = 'letter'
        page.data['nav'] = 'dialect'
        page.data['title'] = "مفردات اللهجة العمانية — حرف #{name} | #{site.config['title']}"
        page.data['description'] = "فهرس مفردات اللهجة العمانية التي تبدأ بحرف #{name}، مع معنى كل مفردة ومنطقتها."
        page.data['canonical'] = "#{base}/dialect/letters/#{slug}/"
        page.data['letter'] = ch
        page.data['letter_name'] = name
        page.data['letter_slug'] = slug
        page.data['entries'] = entries
        page.data['letter_links'] = present.map { |c| { 'ch' => c, 'slug' => SLUG[c], 'name' => NAME[c], 'current' => c == ch } }
        site.pages << page
      end

      # صفحة الفهرس (كل الحروف)
      hub = Jekyll::PageWithoutAFile.new(site, site.source, File.join('dialect', 'letters'), 'index.html')
      hub.data['layout'] = 'letter'
      hub.data['nav'] = 'dialect'
      hub.data['title'] = "فهرس المفردات أبجديًا — #{site.config['title']}"
      hub.data['description'] = 'تصفح مفردات اللهجة العمانية حسب حرفها الأول، مع معنى كل مفردة ومنطقتها.'
      hub.data['canonical'] = "#{base}/dialect/letters/"
      hub.data['letter_links'] = present.map { |c| { 'ch' => c, 'slug' => SLUG[c], 'name' => NAME[c], 'current' => false } }
      hub.data['entries'] = []
      site.pages << hub
    end
  end
end
