require 'digest'
require 'json'

# يولّد لكل مثل صفحة مستقلة على /proverb/<id>/، وملفات JSON مقسّمة على 30 لصفحة الأمثال.
module MahkiOman
  class ProverbPages < Jekyll::Generator
    safe true
    priority :low

    PER_PAGE = 30

    def slug(text)
      Digest::MD5.hexdigest(text)[0, 8]
    end

    # مقتطف قصير من الشرح لقائمة الأمثال (يُعرض كاملًا في صفحة المثل).
    def snippet(text, limit = 110)
      value = text.to_s.strip
      return value if value.length <= limit
      cut = value[0, limit]
      space = cut.rindex(' ')
      cut = cut[0, space] if space && space > limit / 2
      "#{cut.rstrip}…"
    end

    def generate(site)
      proverbs = site.data['proverbs'] || {}
      entries = proverbs['entries'] || []
      sources = site.data['sources'] || {}
      source_key = proverbs['source']
      source_info = sources[source_key] || {}
      base = site.config['url'].to_s.chomp('/')

      items = entries.each_with_index.map do |entry, index|
        text = entry['text'].to_s
        entry_source = (entry['source'] || source_key).to_s
        entry_info = sources[entry_source] || source_info
        {
          'id' => slug(text),
          'text' => text,
          'sharh' => entry['sharh'].to_s,
          'source' => entry_source,
          'source_label' => entry_info['short'].to_s,
          'source_info' => entry_info,
          'index' => index
        }
      end

      # صفحات الأمثال
      items.each_with_index do |item, index|
        page = Jekyll::PageWithoutAFile.new(site, site.source, File.join('proverb', item['id']), 'index.html')
        page.data['layout'] = 'proverb'
        page.data['nav'] = 'proverbs'
        page.data['title'] = "«#{item['text']}» — #{site.config['title']}"
        page.data['description'] = item['sharh'].empty? ? item['text'] : item['sharh']
        page.data['og_type'] = 'article'
        page.data['canonical'] = "#{base}/proverb/#{item['id']}/"
        page.data['proverb'] = item
        page.data['source_info'] = item['source_info']
        page.data['source_key'] = item['source']
        page.data['prev_proverb'] = index.positive? ? items[index - 1] : nil
        page.data['next_proverb'] = (index + 1 < items.length) ? items[index + 1] : nil
        site.pages << page
      end

      # ملفات التقسيم: /data/proverbs/page-N.json
      payload = items.map { |item| { 'id' => item['id'], 'text' => item['text'], 'sharh' => snippet(item['sharh']) } }
      pages = (payload.length.to_f / PER_PAGE).ceil
      (1..pages).each do |number|
        slice = payload[(number - 1) * PER_PAGE, PER_PAGE] || []
        body = JSON.generate({
          'page' => number,
          'pages' => pages,
          'total' => payload.length,
          'has_more' => number < pages,
          'note' => proverbs['note'],
          'source' => source_key,
          'source_label' => source_info['short'],
          'entries' => slice
        })
        json_page = Jekyll::PageWithoutAFile.new(site, site.source, File.join('data', 'proverbs'), "page-#{number}.json")
        json_page.content = body
        json_page.data['layout'] = nil
        json_page.data['sitemap'] = false
        site.pages << json_page
      end

      # فهرس كامل للبحث المحلي والمساعد (بالشرح الكامل)
      full_payload = items.map do |item|
        {
          'id' => item['id'], 'text' => item['text'], 'sharh' => item['sharh'],
          'source' => item['source'], 'source_label' => item['source_label']
        }
      end
      all_page = Jekyll::PageWithoutAFile.new(site, site.source, File.join('data', 'proverbs'), 'all.json')
      all_page.content = JSON.generate({
        'total' => payload.length,
        'source' => source_key,
        'source_label' => source_info['short'],
        'entries' => full_payload
      })
      all_page.data['layout'] = nil
      all_page.data['sitemap'] = false
      site.pages << all_page
    end
  end
end
