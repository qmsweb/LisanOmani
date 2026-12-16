# يولّد صفحة مستقلة لكل مفردة في _data/words.yml على المسار /word/<id>/
module MahkiOman
  class WordPages < Jekyll::Generator
    safe true
    priority :low

    def generate(site)
      words = site.data['words'] || []
      sources = site.data['sources'] || {}
      base = site.config['url'].to_s.chomp('/')

      words.each_with_index do |word, index|
        id = word['id'].to_s
        page = Jekyll::PageWithoutAFile.new(site, site.source, File.join('word', id), 'index.html')

        description = [word['meaning'], word['origin']].reject { |v| v.nil? || v.to_s.empty? }.join(' — ')

        page.data['layout'] = 'word'
        page.data['nav'] = 'dialect'
        page.data['title'] = "«#{word['word']}» — #{site.config['title']}"
        page.data['description'] = description
        page.data['og_type'] = 'article'
        page.data['canonical'] = "#{base}/word/#{id}/"
        page.data['scripts'] = ['/assets/js/word.js']
        page.data['word'] = word
        page.data['source_info'] = sources[word['source']] || {}
        page.data['source_key'] = word['source']
        page.data['prev_word'] = index.positive? ? words[index - 1] : nil
        page.data['next_word'] = (index + 1 < words.length) ? words[index + 1] : nil

        site.pages << page
      end
    end
  end
end
