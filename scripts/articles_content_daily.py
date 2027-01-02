"""Articles published by the daily routine (brandgeo-daily-article), BG-106 on.

Same dict shape as scripts/articles_content.py, plus one extra key, "og",
which scripts/publish_article.py passes to the OG image generator. The
builder ignores keys it does not know, so build_articles.py renders these
exactly like every other article.

Every number in these articles comes from read-only SQL against ai_results,
recorded with its query in docs/growth/content/article-queue/data/. No
person's name goes in this file: the repository is public.

To add the next article: append one more ARTICLES_DAILY.append(dict(...))
block at the end of this file, then run
    python scripts/publish_article.py --slug bg-1NN
"""

ARTICLES_DAILY = []

ARTICLES_DAILY.append(dict(
    slug="bg-106", bid="BG-106", date="2026-10-28", date_label="October 28, 2026", read=7,
    tags=["Original Research", "US Cities", "Local Directories"],
    title="The Directories AI Engines Name When They Recommend Local Professionals",
    h1="The <em>Directories AI Engines Name</em> When They Recommend Local Professionals",
    h1_plain="The Directories AI Engines Name When They Recommend Local Professionals",
    subtitle="We read 591 AI answers to local buyer questions across 20 US cities. Two in three named at least one third-party platform: a lawyer directory, a review site, a real estate portal. Which ones depends almost entirely on the profession.",
    meta_desc="In 591 AI answers across 20 US cities, 66% named a third-party platform such as Super Lawyers, Avvo, Zillow or Expertise.com. Which platforms, by profession and engine.",
    og_desc="Two in three AI answers to local buyer questions named a directory, review site or portal. Lawyers get Super Lawyers and Avvo, agents get Zillow, property managers get Expertise.com and the BBB.",
    ld_desc="Original BrandGEO research counting which third-party platforms ChatGPT, Claude, Gemini, Perplexity and Google AI Mode named in 591 answers to local professional-services questions across 20 US cities.",
    keywords="which directories do ai engines use, ai search local lawyer directories, super lawyers chatgpt, avvo ai search, zillow ai recommendations, expertise.com ai visibility, local seo ai engines directories",
    about=["AI Visibility Research", "Local Search", "Online Directories", "Professional Services"],
    findings=[("66%", "of 591 AI answers to local buyer questions named at least one third-party platform: a directory, review site, portal or professional body"),
              ("95%", "of immigration lawyer answers named one, the highest of any question type we asked; city-specific questions were lowest at 40%"),
              ("125", "answers named Super Lawyers, more than any other platform we counted, in all 20 cities and on all 5 engines"),
              ("48% to 79%", "the range by engine: Google AI Mode named a platform most often, Perplexity least often")],
    faq=[("Do AI engines use directories when recommending local businesses?",
          "In our data they mention them often. Across 591 answers to local buyer questions in 20 US cities, 66% named at least one third-party platform such as Super Lawyers, Avvo, Zillow, Yelp or Expertise.com. We counted names in the answer text, so this shows what engines say, not how they rank."),
         ("Which directories do AI engines name for lawyers?",
          "Super Lawyers (125 answers), Best Lawyers (101), Avvo (89) and Justia (65) led the legal questions, and every one of them appeared in all 20 cities. For immigration questions, the American Immigration Lawyers Association was named in 44 of 98 answers."),
         ("Which platforms do AI engines name for real estate and property management?",
          "For real estate agents, Zillow led with 39 of 98 answers, followed by RealTrends, FastExpert, HomeLight, Redfin and Realtor.com. For property management, the mix shifted toward review and vetting sites: Expertise.com (28 of 99 answers), the BBB (24), Google reviews (23) and Yelp (21)."),
         ("Does being listed on these directories make AI recommend my business?",
          "This study cannot show that. It counts which platforms engines named, not why a firm was picked. What it does show is which platforms the engines treat as worth mentioning in your category, which makes those profiles the first ones worth checking for accuracy and completeness.")],
    related=[("/bg-016.html", "BG-016", "Cross-Engine Consensus: Three or More AI Engines Shared a Name in 17 of 20 Categories",
              "The same kind of city questions read the other way: which firms several engines agreed on."),
             ("/ai-visibility-for-chicago.html", "Chicago", "AI Visibility in Chicago",
              "One of the 20 city studies this dataset comes from, firm by firm."),
             ("/ai-visibility-for-law-firms.html", "Law firms", "AI Visibility for Law Firms",
              "What the legal-services pattern means for a single practice.")],
    cta_h="See which platforms the engines name in your category",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-106.png",
        kicker="BG-106 · Original Research",
        lines=[[("The Directories", "w")], [("AI Engines ", "w"), ("Name", "g")]],
        sub=["591 answers to local buyer questions,",
             "20 US cities, 5 engines."],
        stats=[("66%", "of answers named a third-party platform", "BrandGEO, 20 US cities"),
               ("95%", "of immigration lawyer answers named one", "98 answers, 5 engines"),
               ("125", "answers named Super Lawyers, in all 20 cities", "BrandGEO, July 2026 data"),
               ("48% to 79%", "range by engine, Perplexity to Google AI Mode", "591 answers")],
        footer="Who The Engines Point To",
    ),
    body="""  <p>When someone asks an AI engine for a personal injury lawyer in Houston or a property manager in Phoenix, the answer rarely stops at a list of firms. It tends to explain why those firms, and the explanation often leans on someone else: a lawyer rated by Super Lawyers, an agent ranked on Zillow, a manager with an A+ from the Better Business Bureau. We wanted to know how often that happens, and which platforms the engines reach for.</p>

  <p><strong>In 591 answers across 20 US cities, 390 named at least one third-party platform. That is 66%, two answers in three.</strong> Which platform depended almost entirely on the profession being asked about.</p>

  <div class="callout">
    <div class="callout-label">How this was measured, and what it cannot tell you</div>
    <p>We asked six local buyer questions in each of 20 US cities: a personal injury lawyer, real estate agents, a property management company, an immigration lawyer, and two questions specific to that city's economy, such as entertainment lawyers in Los Angeles or craft breweries in San Diego. Five engines answered each one: ChatGPT, Claude, Gemini, Perplexity and Google AI Mode. Collection ran on July 24 and 25, 2026, and 591 answers came back usable.</p>
    <p>We then searched each answer's text for 30 platform names. Where an engine's stored answer includes its source links, a link to the platform counts as a mention. A mention is not a ranking factor: it tells you what the engine said, not how it chose. We dropped U.S. News from the count because a plain text match could not tell its legal rankings apart from unrelated uses of the word "news".</p>
  </div>

  <h2>By question: lawyers get directories, everyone gets reviews</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Question type</th><th>Answers</th><th>Named a platform</th><th>Share</th></tr></thead>
    <tbody>
      <tr><td>Immigration lawyer</td><td>98</td><td>93</td><td>95%</td></tr>
      <tr><td>Personal injury lawyer</td><td>98</td><td>80</td><td>82%</td></tr>
      <tr><td>Real estate agents</td><td>98</td><td>70</td><td>71%</td></tr>
      <tr><td>Property management</td><td>99</td><td>67</td><td>68%</td></tr>
      <tr><td>City-specific questions</td><td>198</td><td>80</td><td>40%</td></tr>
    </tbody>
  </table>
  </div>

  <p>Legal questions pulled the most platform names. For an immigration lawyer, 93 of 98 answers named at least one. The city-specific questions sat far lower at 40%, partly because several of them were not about professional services at all: hotels, coffee roasters and breweries do not have a Super Lawyers.</p>

  <h2>The platforms, counted</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Platform</th><th>Answers</th><th>Cities (of 20)</th><th>Engines (of 5)</th><th>Where it showed up most</th></tr></thead>
    <tbody>
      <tr><td>Super Lawyers</td><td>125</td><td>20</td><td>5</td><td>Immigration 50, personal injury 49</td></tr>
      <tr><td>Best Lawyers</td><td>101</td><td>20</td><td>5</td><td>City-specific 38, immigration 33</td></tr>
      <tr><td>Avvo</td><td>89</td><td>20</td><td>5</td><td>Immigration 53, personal injury 29</td></tr>
      <tr><td>Expertise.com</td><td>72</td><td>20</td><td>5</td><td>Property management 28, real estate 16</td></tr>
      <tr><td>Yelp</td><td>71</td><td>19</td><td>5</td><td>Property management 21, real estate 19</td></tr>
      <tr><td>Justia</td><td>65</td><td>20</td><td>5</td><td>Immigration 43, personal injury 17</td></tr>
      <tr><td>Chambers</td><td>59</td><td>18</td><td>4</td><td>City-specific 42</td></tr>
      <tr><td>Zillow</td><td>49</td><td>20</td><td>5</td><td>Real estate 39, property management 10</td></tr>
      <tr><td>AILA</td><td>44</td><td>20</td><td>4</td><td>Immigration only</td></tr>
      <tr><td>Google reviews</td><td>43</td><td>18</td><td>5</td><td>Property management 23</td></tr>
      <tr><td>Reddit</td><td>41</td><td>17</td><td>4</td><td>Spread across all five types</td></tr>
      <tr><td>BBB</td><td>35</td><td>17</td><td>5</td><td>Property management 24</td></tr>
    </tbody>
  </table>
  </div>

  <p>Below these, a long tail: Martindale (22 answers), RealTrends (20), FastExpert (19), HomeLight (18), Redfin (16), Realtor.com (13), NARPM, the property managers' association (11), Thumbtack (9) and FindLaw (5).</p>

  <h2>Three patterns worth noticing</h2>

  <p><strong>Legal directories travel as credentials.</strong> Super Lawyers appeared in more answers than any other platform we counted, and most of those mentions read as a credential attached to a named firm, in the form "recognized by Super Lawyers", rather than as advice to go and search the directory. Avvo and Justia worked more like places to look. For an immigration question, Avvo appeared in 53 of 98 answers and the American Immigration Lawyers Association in 44.</p>

  <p><strong>Property management is judged on reviews.</strong> No single directory owns it. Expertise.com, the BBB, Google reviews and Yelp each appeared in 21 to 28 of the 99 answers. Expertise.com leaned heavily on one engine: 57 of its 72 mentions came from ChatGPT.</p>

  <p><strong>Real estate agents are filtered through portals.</strong> Zillow appeared in 39 of 98 agent answers, and agent-ranking sites such as RealTrends, FastExpert and HomeLight filled most of the rest. Many of these answers recommend individual agents rather than brokerages, with the portal supplying the evidence.</p>

  <h2>By engine</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Engine</th><th>Answers</th><th>Named a platform</th><th>Share</th></tr></thead>
    <tbody>
      <tr><td>Google AI Mode</td><td>111</td><td>88</td><td>79%</td></tr>
      <tr><td>ChatGPT</td><td>120</td><td>91</td><td>76%</td></tr>
      <tr><td>Claude</td><td>120</td><td>85</td><td>71%</td></tr>
      <tr><td>Gemini</td><td>120</td><td>68</td><td>57%</td></tr>
      <tr><td>Perplexity</td><td>120</td><td>58</td><td>48%</td></tr>
    </tbody>
  </table>
  </div>

  <p>Every engine named platforms, but not equally. Google AI Mode and ChatGPT did so in roughly three answers out of four. Perplexity did so in under half.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>Find your category in the tables above and check your profile on each platform the engines name for it. A lawyer's first stops are Super Lawyers, Best Lawyers, Avvo and Justia, plus AILA for immigration work. An agent's are Zillow and the agent-ranking sites. A property manager's are Expertise.com, the BBB, Google reviews and Yelp.</p>
    <p>Check that the facts match your own website: name, address, practice areas, years in business. This study cannot promise that a better profile gets you recommended. It does show that these are the pages engines quote when they explain a recommendation, so an outdated one is the one most likely to be repeated back to a buyer.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-107", bid="BG-107", date="2026-10-31", date_label="October 31, 2026", read=6,
    tags=["Original Research", "US Cities", "Perplexity"],
    title="When an AI Engine Names No One: 15 Answers With No Firm in Them",
    h1="When an AI Engine <em>Names No One</em>",
    h1_plain="When an AI Engine Names No One",
    subtitle="We asked five AI engines for the best local professionals in 20 US cities and read every answer that looked empty. Four engines named at least one firm every time. Perplexity named none in 15 of 120 answers, and in half the cities it named no real estate agent at all.",
    meta_desc="In 591 AI answers to local buyer questions across 20 US cities, Perplexity named no firm in 15 of 120. ChatGPT, Claude, Gemini and Google AI Mode always named one.",
    og_desc="Four engines named a firm in every answer. Perplexity named none in 15 of 120, including no real estate agent in 10 of 20 cities. What a no-name answer looks like and what it means for local firms.",
    ld_desc="Original BrandGEO research counting the answers in which ChatGPT, Claude, Gemini, Perplexity and Google AI Mode named no firm at all, across 591 answers to local professional-services questions in 20 US cities.",
    keywords="perplexity no results local businesses, ai engine refuses to recommend, perplexity real estate agents, ai search no recommendation, local ai visibility perplexity, chatgpt vs perplexity local recommendations",
    about=["AI Visibility Research", "Local Search", "Perplexity", "Professional Services"],
    findings=[("15 of 120", "Perplexity answers named no firm, brokerage or individual professional at all"),
              ("0", "such answers from ChatGPT, Claude, Gemini or Google AI Mode across their 471 answers"),
              ("10 of 20", "cities where Perplexity named no real estate agent for a home buyer"),
              ("12", "Perplexity answers said in plain words that its search results were missing or too thin to verify a recommendation")],
    faq=[("Do AI engines always recommend a business when asked for the best one?",
          "Not always. In our 591 answers across 20 US cities, ChatGPT, Claude, Gemini and Google AI Mode named at least one firm every time. Perplexity named none in 15 of its 120 answers and gave advice on how to choose instead."),
         ("Why did Perplexity not name any real estate agents?",
          "We can only report what it said, not why. In several answers it wrote that it had no search results to verify which agents were best, then offered a checklist or pointed to a ranking list. It did this for real estate agents in 10 of the 20 cities."),
         ("Which questions were most likely to get no names?",
          "Real estate agents, by a wide margin: 10 of 20 Perplexity answers named no agent or brokerage. Immigration lawyers and city-specific questions had 2 each, personal injury 1, and property management none."),
         ("What should a local firm do about answers that name no one?",
          "Check the same question on more than one engine. An empty answer on one engine is not the same as being absent everywhere: in these cities every other engine that answered named firms for the same questions. Track each engine separately rather than averaging them.")],
    related=[("/bg-106.html", "BG-106", "The Directories AI Engines Name When They Recommend Local Professionals",
              "The same 591 answers, read for the platforms engines lean on."),
             ("/bg-016.html", "BG-016", "Cross-Engine Consensus: Three or More AI Engines Shared a Name in 17 of 20 Categories",
              "How often several engines agree on the same firm in a city."),
             ("/ai-visibility-for-real-estate.html", "Real estate", "AI Visibility for Real Estate",
              "What these answers mean for an agent or brokerage.")],
    cta_h="See which engines name you, and which name no one",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-107.png",
        kicker="BG-107 · Original Research",
        lines=[[("When an AI Engine", "w")], [("Names ", "w"), ("No One", "g")]],
        sub=["591 answers to local buyer questions,",
             "20 US cities, 5 engines."],
        stats=[("15 of 120", "Perplexity answers named no firm at all", "BrandGEO, 20 US cities"),
               ("0", "such answers from the other four engines", "471 answers"),
               ("10 of 20", "cities with no real estate agent named", "Perplexity, buyer question"),
               ("12", "answers said its results were too thin", "Perplexity, 120 answers")],
        footer="The Empty Answer",
    ),
    body="""  <p>Most of what we publish counts which firms AI engines recommend. This one counts the answers where an engine recommended nobody. You ask for the best real estate agent in Seattle and the reply is a checklist: interview three agents, read reviews, ask about local experience. Useful advice, and not a single name in it.</p>

  <p><strong>Across 591 answers in 20 US cities, four engines named at least one firm every time. Perplexity named none in 15 of its 120 answers.</strong> Ten of those fifteen were about real estate agents.</p>

  <div class="callout">
    <div class="callout-label">How this was measured, and what it cannot tell you</div>
    <p>We asked six local buyer questions in each of 20 US cities: a personal injury lawyer, real estate agents for a home buyer, a property management company, an immigration lawyer, and two questions specific to that city's economy. ChatGPT, Claude, Gemini, Perplexity and Google AI Mode answered each one on July 24 and 25, 2026, and 591 answers came back usable.</p>
    <p>Our automatic firm extractor came back empty on 162 of those answers, but it misses bullet lists, so we did not trust it. We read all 162 by hand. An answer counts as "named no firm" only if it gives no firm, brokerage or individual professional at all. Pointing to a ranking list or a directory without naming anyone in it still counts as no firm. We report what the engines wrote. We cannot tell you why they wrote it, and one collection run in July is not a statement about how these engines behave on other days.</p>
  </div>

  <h2>By engine</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Engine</th><th>Answers</th><th>Named no firm</th><th>Said its results were missing or too thin</th></tr></thead>
    <tbody>
      <tr><td>ChatGPT</td><td>120</td><td>0</td><td>0</td></tr>
      <tr><td>Claude</td><td>120</td><td>0</td><td>0</td></tr>
      <tr><td>Gemini</td><td>120</td><td>0</td><td>0</td></tr>
      <tr><td>Google AI Mode</td><td>111</td><td>0</td><td>0</td></tr>
      <tr><td>Perplexity</td><td>120</td><td>15</td><td>12</td></tr>
    </tbody>
  </table>
  </div>

  <p>The other four engines sometimes hedged. One Gemini answer opened by calling a single best list impossible and subjective, then named five firms anyway. That counts as naming a firm. Only Perplexity left answers with nobody in them.</p>

  <p>Perplexity's answers were also short. They averaged 1,341 characters, against 3,111 for Claude and 8,823 for Google AI Mode. Its fifteen no-name answers averaged 1,149.</p>

  <h2>By question: real estate agents stand out</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Question type (Perplexity)</th><th>Answers</th><th>Named no firm</th></tr></thead>
    <tbody>
      <tr><td>Real estate agents</td><td>20</td><td>10</td></tr>
      <tr><td>Immigration lawyer</td><td>20</td><td>2</td></tr>
      <tr><td>City-specific questions</td><td>40</td><td>2</td></tr>
      <tr><td>Personal injury lawyer</td><td>20</td><td>1</td></tr>
      <tr><td>Property management</td><td>20</td><td>0</td></tr>
    </tbody>
  </table>
  </div>

  <p>For a home buyer looking for an agent, Perplexity named no agent and no brokerage in Chicago, Philadelphia, Atlanta, Washington DC, Boston, Seattle, San Diego, Denver, Minneapolis and Baltimore. In the other ten cities it named agents or teams. For property managers it always named companies. The fifteen empty answers fall in 12 of the 20 cities, so this is not one city's quirk.</p>

  <h2>What an empty answer looks like</h2>

  <p>Twelve Perplexity answers said in plain words that its search results were missing or too thin to recommend anyone, along the lines of not having search results to verify which agents are currently best. Nine of those twelve then named no one. The other three named one or two firms while warning that the results were thin.</p>

  <p>The remaining six empty answers declined without saying so. One pointed to a published ranking of law firms without naming a firm from it. One pointed to a city magazine's list of top agents. One listed agent directories. The others gave criteria and questions to ask in an interview.</p>

  <h2>The near misses</h2>

  <p>Three more Perplexity answers came close. Asked for law firms that handle medical device work in Minneapolis, automotive and manufacturing work in Detroit, and home services in Phoenix, it said the results were too limited and then named one or two firms. In the Detroit answer it added that the one firm it found was a poor match for the question. We counted all three as answers that named a firm, so the 15 is the strict number. A looser reading, counting any answer that warned it could not really recommend anyone, would put Perplexity at 18 of 120.</p>

  <p>The contrast with property management is worth noting. Perplexity named companies in all 20 of those answers, and its property management answers were its longest, averaging 1,947 characters. In the same run, the same engine had no trouble naming companies for that question.</p>

  <p>None of these answers is wrong, exactly. The advice is sensible. But for a local firm the result is the same as not being mentioned, and for a buyer it means a second search somewhere else.</p>

  <h2>Why this matters for how you measure</h2>

  <p>If you average visibility across engines, an empty answer looks like a firm that lost. Here it is an engine that did not pick anyone. In all ten cities where Perplexity named no agent, every other engine that answered named agents or brokerages for the same question. That is 38 answers, because Google AI Mode returned no usable answer in two of those cities. A firm checking only Perplexity would conclude it is invisible in its market. A firm checking only ChatGPT would never see the gap.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>Read each engine's answer to your buyers' question separately, and record "named no one" as its own result, not as a miss. If you are a real estate agent or brokerage, check Perplexity in particular, because that is where we saw empty answers most often.</p>
    <p>An empty answer is not a verdict on your firm. It tells you that, on that day, the engine did not find enough it trusted to name anyone. This study cannot say what would change that. It can say that four other engines answered the same question with names, so the question itself is not unanswerable.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-108", bid="BG-108", date="2026-11-01", date_label="November 1, 2026", read=6,
    tags=["Original Research", "US Cities", "Reviews"],
    title="How Often AI Engines Quote Star Ratings When They Recommend Local Firms",
    h1="How Often AI Engines <em>Quote Star Ratings</em>",
    h1_plain="How Often AI Engines Quote Star Ratings",
    subtitle="We read 591 AI answers to local buyer questions across 20 US cities and counted every star rating and review count. One answer in three quoted one. For property managers it was two in three, and the ratings quoted were almost all 4.5 or higher.",
    meta_desc="In 591 AI answers across 20 US cities, 186 quoted a star rating or review count. Property management answers did so 66% of the time. 86% of quoted ratings were 4.5 or higher.",
    og_desc="One AI answer in three quoted a star rating or a review count for the firms it named. Property managers two in three, city-specific questions one in eleven. Google AI Mode and Perplexity quoted them most.",
    ld_desc="Original BrandGEO research counting how often ChatGPT, Claude, Gemini, Perplexity and Google AI Mode quoted star ratings and review counts in 591 answers to local professional-services questions across 20 US cities.",
    keywords="do ai engines use google reviews, ai search star ratings, chatgpt google reviews local business, perplexity avvo rating, ai recommendations review count, property management ai search reviews",
    about=["AI Visibility Research", "Local Search", "Online Reviews", "Professional Services"],
    findings=[("186 of 591", "answers quoted a star rating or a review count for a firm they named"),
              ("65 of 99", "property management answers quoted one, against 18 of 198 city-specific answers"),
              ("86%", "of the ratings quoted were 4.5 or higher; 5 of 267 were below 4.0"),
              ("14 of 20", "Perplexity immigration answers quoted a rating, most of them a 5.0 from a lawyer directory")],
    faq=[("Do AI engines mention Google reviews when they recommend a business?",
          "Often, though not always. In 591 answers across 20 US cities, 186 quoted a star rating or a review count. Google was the platform engines tied those numbers to most often, followed by lawyer directories, Zillow and Yelp."),
         ("Which engine quotes ratings most?",
          "Google AI Mode quoted a rating or review count in 57 of its 111 answers and Perplexity in 50 of 120. Gemini did so in 31, ChatGPT in 28 and Claude in 20, each out of 120."),
         ("What ratings do the firms in AI answers have?",
          "Almost all of the ratings engines quoted were high. Of 267 distinct ratings, 229 were 4.5 or higher, 169 were 4.8 or higher and 74 were a perfect 5.0. Only five were below 4.0. We cannot say whether lower-rated firms were left out or simply described without a number."),
         ("Does a better rating get a firm recommended by AI?",
          "This study cannot say. It counts what the engines wrote, not why they picked a firm. It does show that when an engine backs a recommendation with a number, the number is almost always high, and it is usually a Google rating or a directory rating.")],
    related=[("/bg-106.html", "BG-106", "The Directories AI Engines Name When They Recommend Local Professionals",
              "The same 591 answers, read for the platforms engines name."),
             ("/bg-107.html", "BG-107", "When an AI Engine Names No One: 15 Answers With No Firm in Them",
              "The answers where an engine recommended nobody at all."),
             ("/ai-visibility-for-real-estate.html", "Real estate", "AI Visibility for Real Estate",
              "What these answers mean for an agent, brokerage or property manager.")],
    cta_h="See what AI engines say about your firm",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-108.png",
        kicker="BG-108 · Original Research",
        lines=[[("AI Engines Quote", "w")], [("Star Ratings", "g")]],
        sub=["591 answers to local buyer questions,",
             "20 US cities, 5 engines."],
        stats=[("186 of 591", "answers quoted a rating or review count", "BrandGEO, 20 US cities"),
               ("65 of 99", "property management answers did", "all 5 engines"),
               ("86%", "of quoted ratings were 4.5 or higher", "267 ratings"),
               ("5 of 267", "quoted ratings were below 4.0", "all 5 engines")],
        footer="The Rating in the Answer",
    ),
    body="""  <p>When an AI engine recommends a local firm, it usually says why: years in practice, a specialty, an award. Sometimes the reason is a number. A 4.9 rating from 600 reviews. A perfect 5.0 on a lawyer directory. We wanted to know how often that happens, on which engines, and for which kinds of firms.</p>

  <p><strong>Across 591 answers in 20 US cities, 186 quoted a star rating or a review count for a firm they named.</strong> For property managers the share was two in three. For questions about a city's own economy it was about one in eleven. And the ratings that did appear were almost all high.</p>

  <div class="callout">
    <div class="callout-label">How this was measured, and what it cannot tell you</div>
    <p>We asked six local buyer questions in each of 20 US cities: a personal injury lawyer, real estate agents for a home buyer, a property management company, an immigration lawyer, and two questions specific to that city's economy. ChatGPT, Claude, Gemini, Perplexity and Google AI Mode answered each one on July 24 and 25, 2026, and 591 answers came back usable.</p>
    <p>We searched the answer text for a star rating (such as 4.8 stars, 4.9/5, 5 out of 5, or a 4.7 Google rating) and for a review count (such as 600 reviews or 1,200+ Google reviews), and read the matches by hand to check the patterns. One Google AI Mode answer was removed because its only match was a hotel class filter in a link title. Our stored copy of a Claude answer stops at about 2,500 characters and of a Google AI Mode answer at 10,000, so a rating quoted late in a long answer can be missed. We did not check whether any quoted rating was correct. We report what the engines wrote, not why they wrote it, and one collection run in July is not a statement about other days.</p>
  </div>

  <h2>By engine</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Engine</th><th>Answers</th><th>Quoted a star rating</th><th>Quoted a review count</th><th>Either</th></tr></thead>
    <tbody>
      <tr><td>Google AI Mode</td><td>111</td><td>44</td><td>38</td><td>57 (51%)</td></tr>
      <tr><td>Perplexity</td><td>120</td><td>47</td><td>22</td><td>50 (42%)</td></tr>
      <tr><td>Gemini</td><td>120</td><td>25</td><td>17</td><td>31 (26%)</td></tr>
      <tr><td>ChatGPT</td><td>120</td><td>22</td><td>24</td><td>28 (23%)</td></tr>
      <tr><td>Claude</td><td>120</td><td>19</td><td>10</td><td>20 (17%)</td></tr>
      <tr><td><strong>All five</strong></td><td>591</td><td>157</td><td>111</td><td>186 (31%)</td></tr>
    </tbody>
  </table>
  </div>

  <p>Google AI Mode often set the rating out as its own line under each firm, a score followed by a review count. Perplexity quoted a rating more often than a review count, and many of its ratings were a flat 5.0 next to an individual lawyer's listing. Claude, which answered from its own knowledge rather than a live search, quoted numbers least.</p>

  <h2>By question: property managers get rated, city questions do not</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Question type</th><th>Answers</th><th>Quoted a rating or review count</th></tr></thead>
    <tbody>
      <tr><td>Property management</td><td>99</td><td>65 (66%)</td></tr>
      <tr><td>Real estate agents</td><td>98</td><td>37 (38%)</td></tr>
      <tr><td>Personal injury lawyer</td><td>98</td><td>33 (34%)</td></tr>
      <tr><td>Immigration lawyer</td><td>98</td><td>33 (34%)</td></tr>
      <tr><td>City-specific questions</td><td>198</td><td>18 (9%)</td></tr>
    </tbody>
  </table>
  </div>

  <p>Property management stands out on every engine. Google AI Mode quoted a rating or review count in 17 of its 19 property management answers, Perplexity in 17 of 20 and ChatGPT in 14 of 20. Even Claude did so in 7 of 20. A landlord choosing a manager gets a score far more often than a buyer choosing a lawyer.</p>

  <p>Immigration lawyers show the biggest gap between engines. Perplexity quoted a rating or review count in 15 of its 20 immigration answers, usually a 5.0 from a lawyer directory listing. ChatGPT did so in 1 of 20. The same question, asked on the same days, came back with a score on one engine and almost never on the other.</p>

  <p>The city-specific questions, about the industries a city is known for, rarely came with ratings at all: 18 of 198 answers. Those answers named firms by what they do, not by what their customers said.</p>

  <h2>The ratings that appear are high</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Rating quoted</th><th>Count</th><th>Share</th></tr></thead>
    <tbody>
      <tr><td>Exactly 5.0</td><td>74</td><td>28%</td></tr>
      <tr><td>4.8 or higher (including 5.0)</td><td>169</td><td>63%</td></tr>
      <tr><td>4.5 or higher (including the above)</td><td>229</td><td>86%</td></tr>
      <tr><td>Below 4.0</td><td>5</td><td>2%</td></tr>
    </tbody>
  </table>
  </div>

  <p>We pulled every distinct rating out of the 145 answers that quoted a numeric score: 267 in all, with a median of 4.8. Only five were below 4.0, and engines did quote them, such as a 3.5 out of 5 from more than 2,500 reviews.</p>

  <p>That does not prove engines leave out lower-rated firms. A firm with a 4.1 may be named without its score. What it does show is that when an engine reaches for a number to back up a recommendation, that number is almost always 4.5 or above.</p>

  <h2>Where the numbers come from</h2>

  <p>Google was the platform engines tied a rating or review count to most often. Lawyer directories came next for legal questions: twelve Perplexity answers tied a rating to Avvo. Real estate answers leaned on Zillow, and property management answers on Google and Yelp. This overlaps with the platforms we counted in <a href="/bg-106.html">BG-106</a>, but here the platform is not just named, it is quoted as a score.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>Look up the rating and review count an engine would find for you on Google and, if you are a lawyer, on the main lawyer directories; if you are an agent, on Zillow. If you manage property, treat this as a priority: two in three answers in your category quoted a number.</p>
    <p>This study cannot promise that more reviews get you recommended. It does show that a score is one of the facts engines repeat to buyers when they explain a choice, and that the scores they repeat are high. If yours is out of date or thin, that is the number a buyer may read first.</p>
  </div>""",
))


ARTICLES_DAILY.append(dict(
    slug="bg-109", bid="BG-109", date="2026-11-02", date_label="November 2, 2026", read=6,
    tags=["Original Research", "US Cities", "Local Search"],
    title="How Often AI Engines Give a Street Address or Phone Number for the Firms They Name",
    h1="How Often AI Engines Give <em>an Address or a Phone Number</em>",
    h1_plain="How Often AI Engines Give an Address or a Phone Number",
    subtitle="We read 591 AI answers to local buyer questions across 20 US cities and counted every street address and phone number. Google AI Mode printed an address in 77 of its 111 answers. Gemini printed none. The other three engines rarely did.",
    meta_desc="In 591 AI answers across 20 US cities, 103 gave a street address for a firm. 77 of them came from Google AI Mode. Gemini gave none, ChatGPT gave two, and phone numbers were rare outside Google AI Mode.",
    og_desc="Google AI Mode gave a street address in 69% of its answers to local buyer questions. ChatGPT did in 2 of 120 and Gemini in none. Whether a buyer gets your address from an AI answer depends on the engine they ask.",
    ld_desc="Original BrandGEO research counting street addresses, phone numbers and links in 591 answers from ChatGPT, Claude, Gemini, Perplexity and Google AI Mode to local professional-services questions across 20 US cities.",
    keywords="does ai give business address, ai search phone number local business, google ai mode business address, chatgpt local business contact details, ai recommendations nap, local seo ai engines address",
    about=["AI Visibility Research", "Local Search", "Business Listings", "Professional Services"],
    findings=[("77 of 111", "Google AI Mode answers gave a street address for at least one firm they named"),
              ("0 of 120", "Gemini answers gave a street address; ChatGPT gave one in 2 of 120"),
              ("4 of 4", "phone numbers ChatGPT gave belonged to court, referral or legal aid lines, not to firms"),
              ("35 of 98", "immigration lawyer answers carried an address or a phone number, the highest share of any question")],
    faq=[("Do AI engines give the address of the businesses they recommend?",
          "It depends almost entirely on the engine. In 591 answers across 20 US cities, Google AI Mode gave a street address in 77 of 111 answers. Perplexity did in 10 of 120, Claude in 14, ChatGPT in 2 and Gemini in none."),
         ("Do AI engines give phone numbers for local firms?",
          "Rarely in the answer itself. Claude gave a phone number in 9 of its 120 answers, usually for a named firm, from its own knowledge. ChatGPT gave 4, all for public referral or legal aid lines. Google AI Mode showed numbers in 37 answers, many of them inside the page text it quoted from its sources. Gemini and Perplexity gave none."),
         ("Do AI answers link to the firm's website?",
          "ChatGPT and Google AI Mode put links in almost every answer: 119 of 120 and 111 of 111. Claude did in 7 answers, and Gemini and Perplexity in none of the stored text. Many of the web addresses that did appear belonged to directories, not to the firms."),
         ("Does having a correct address online get a firm recommended by AI?",
          "This study cannot say. It counts what the engines wrote, not why they picked a firm. It does show that on Google AI Mode the address is part of how a firm is presented, so an out of date address is the one a buyer may read.")],
    related=[("/bg-108.html", "BG-108", "How Often AI Engines Quote Star Ratings When They Recommend Local Firms",
              "The same 591 answers, read for ratings and review counts."),
             ("/bg-106.html", "BG-106", "The Directories AI Engines Name When They Recommend Local Professionals",
              "The platforms engines name when they recommend a firm."),
             ("/ai-visibility-for-real-estate.html", "Real estate", "AI Visibility for Real Estate",
              "What these answers mean for an agent, brokerage or property manager.")],
    cta_h="See what AI engines say about your firm",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-109.png",
        kicker="BG-109 · Original Research",
        lines=[[("Address in the", "w")], [("AI Answer", "g")]],
        sub=["591 answers to local buyer questions,",
             "20 US cities, 5 engines."],
        stats=[("77 of 111", "Google AI Mode answers gave an address", "BrandGEO, 20 US cities"),
               ("0 of 120", "Gemini answers gave one", "same questions"),
               ("2 of 120", "ChatGPT answers gave one", "same questions"),
               ("103 of 591", "answers gave an address overall", "all 5 engines")],
        footer="Where the Buyer Finds You",
    ),
    body="""  <p>A buyer who asks an AI engine for an immigration lawyer or a property manager gets names. Sometimes they also get what they need to act on a name: a street address, a phone number, a link. We wanted to know how often each engine hands over those details, and for which kinds of firms.</p>

  <p><strong>Across 591 answers in 20 US cities, 103 gave a street address for at least one firm they named, and 77 of those 103 came from one engine, Google AI Mode.</strong> Gemini gave no address at all. ChatGPT gave two. Phone numbers were rarer still in the answer text, and the ones ChatGPT gave were public help lines, not firms.</p>

  <div class="callout">
    <div class="callout-label">How this was measured, and what it cannot tell you</div>
    <p>We asked six local buyer questions in each of 20 US cities: a personal injury lawyer, real estate agents for a home buyer, a property management company, an immigration lawyer, and two questions specific to that city's economy. ChatGPT, Claude, Gemini, Perplexity and Google AI Mode answered each one on July 24 and 25, 2026, and 591 answers came back usable.</p>
    <p>We searched the answer text for a US street address (a house number followed by a street name and a word such as Street, Avenue, Boulevard, Road or Suite) and for a US phone number, and read about a hundred matches by hand. One Gemini match was a newspaper name, not an address, and was removed. Google AI Mode answers often include the page text of the sources they cite, so some of its addresses and many of its phone numbers sit inside that quoted text rather than in the engine's own sentences. Our stored copy of a Claude answer stops at about 2,500 characters and of a Google AI Mode answer at 10,000. We did not check whether any address or number was correct, and we print none of them here. We report what the engines wrote, not why they wrote it, and one collection run in July is not a statement about other days.</p>
  </div>

  <h2>By engine</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Engine</th><th>Answers</th><th>Gave a street address</th><th>Gave a phone number</th><th>Contained a link</th></tr></thead>
    <tbody>
      <tr><td>Google AI Mode</td><td>111</td><td>77 (69%)</td><td>37</td><td>111</td></tr>
      <tr><td>Claude</td><td>120</td><td>14 (12%)</td><td>9</td><td>7</td></tr>
      <tr><td>Perplexity</td><td>120</td><td>10 (8%)</td><td>0</td><td>0</td></tr>
      <tr><td>ChatGPT</td><td>120</td><td>2 (2%)</td><td>4</td><td>119</td></tr>
      <tr><td>Gemini</td><td>120</td><td>0</td><td>0</td><td>0</td></tr>
      <tr><td><strong>All five</strong></td><td>591</td><td>103 (17%)</td><td>50</td><td>237</td></tr>
    </tbody>
  </table>
  </div>

  <p>Google AI Mode often set out each firm with its own line for the address, sometimes as a map link, and it rarely stopped at one. Its 77 answers with an address held 313 distinct address strings between them, about four per answer. The other four engines together held 35.</p>

  <p>The gap is not about whether an engine searched the web. ChatGPT searched and linked a source in 119 of its 120 answers, yet gave an address in only two. Claude, which answered from its own knowledge with no live search, gave an address in 14 answers and a phone number in 9, usually for a named firm and often on a line of its own under the firm's name. Nobody checked those numbers against the firms, and a phone number recalled from training data can be out of date.</p>

  <h2>The phone numbers ChatGPT gave were not firms</h2>

  <p>ChatGPT gave a phone number in four answers. All four were public lines: a county lawyer referral service listed by a state court guide, a court resource's referral number, a bar association pro bono intake line, and a nonprofit immigration help line listed by a state legal aid office. In those answers ChatGPT pointed the buyer to a service that hands out names, not to a firm.</p>

  <p>Google AI Mode showed a number in 37 answers, but much of that came with the source text it quoted: a firm's office page, an agent's profile, a listing title, and in a few cases a fax line. Gemini and Perplexity gave no phone number in any of their 240 answers.</p>

  <h2>By question: immigration answers carry the most contact details</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Question type</th><th>Answers</th><th>Gave an address or phone number</th><th>Google AI Mode answers with an address</th></tr></thead>
    <tbody>
      <tr><td>Immigration lawyer</td><td>98</td><td>35 (36%)</td><td>15 of 18</td></tr>
      <tr><td>Property management</td><td>99</td><td>25 (25%)</td><td>18 of 19</td></tr>
      <tr><td>Personal injury lawyer</td><td>98</td><td>18 (18%)</td><td>13 of 18</td></tr>
      <tr><td>City-specific questions</td><td>198</td><td>29 (15%)</td><td>20 of 38</td></tr>
      <tr><td>Real estate agents</td><td>98</td><td>12 (12%)</td><td>11 of 18</td></tr>
    </tbody>
  </table>
  </div>

  <p>Immigration answers carried an address or phone number most often, on every engine that gave any. Claude gave contact details in 8 of its 20 immigration answers and Perplexity an address in 5. On Google AI Mode, property management came closest to every answer: 18 of 19 gave an address.</p>

  <p>Real estate agents came last. An agent is often presented by brokerage and by profile page rather than by office, and 12 of 98 answers gave an address or a phone number.</p>

  <h2>Websites: the link is usually a directory</h2>

  <p>Links split the engines in two. ChatGPT and Google AI Mode linked in nearly every answer; Gemini and Perplexity linked in none of our stored text. Where Claude, Gemini or Perplexity did write out a web address, it was usually a directory or a listing site rather than the firm's own site. So a buyer reading those three engines often gets a firm's name and the name of a directory, and has to search again to reach the firm.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>Check the address and phone number Google shows for your firm, because on Google AI Mode those details are part of how a firm is presented, often in the answer itself. If you have moved office, the old address may be the one a buyer reads first.</p>
    <p>Do not count on the other engines to carry your contact details. On ChatGPT, Gemini and Perplexity the buyer mostly gets your name, and has to find you from there. That makes your name and your directory listings the parts that have to be easy to find. This study cannot promise that a correct address gets you recommended; it shows where the address appears when you are.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-110", bid="BG-110", date="2026-11-03", date_label="November 3, 2026", read=6,
    tags=["Original Research", "US Cities", "Pricing"],
    title="What Fees AI Engines Quote When They Recommend Lawyers, Agents and Property Managers",
    h1="What Fees AI Engines Quote <em>When They Recommend a Firm</em>",
    h1_plain="What Fees AI Engines Quote When They Recommend a Firm",
    subtitle="We read 591 AI answers to local buyer questions across 20 US cities for fees. Engines explain how firms charge far more often than they put a number on it. Property management is the one profession where a percentage shows up regularly.",
    meta_desc="In 591 AI answers across 20 US cities, 64 of 98 personal injury answers mentioned contingency fees but only 3 quoted a percentage. Property management answers quoted a fee in 20 of 99, with figures from 4% to 12.9%.",
    og_desc="AI engines tell buyers how lawyers and agents charge, but rarely how much. A fee percentage appeared in 25 of 591 answers, 20 of them about property management. Perplexity quoted none.",
    ld_desc="Original BrandGEO research counting fee mentions and quoted fee percentages in 591 answers from ChatGPT, Claude, Gemini, Perplexity and Google AI Mode to local professional-services questions across 20 US cities.",
    keywords="ai engines quote fees, chatgpt property management fee, ai contingency fee lawyer, ai real estate commission answer, how ai describes pricing, ai recommendations pricing professional services",
    about=["AI Visibility Research", "Pricing", "Professional Services", "Local Search"],
    findings=[("25 of 591", "answers quoted a fee percentage at all, 20 of them about property management"),
              ("64 vs 3", "personal injury answers that mentioned contingency fees, against those that gave a percentage"),
              ("15 of 20", "ChatGPT real estate answers told the buyer to ask how the buyer's agent is paid; no other engine did"),
              ("0", "fee percentages quoted by Perplexity across all 120 of its answers")],
    faq=[("Do AI engines tell buyers what a lawyer or agent charges?",
          "They usually describe how a firm charges, not how much. In 98 personal injury answers across 20 US cities, 64 mentioned contingency fees and 63 a free consultation, but only 3 gave a percentage. Real estate answers mentioned commission in 24 of 98 and gave a rate in 2."),
         ("Which profession do AI engines quote fees for most often?",
          "Property management. 20 of 99 answers quoted a management fee as a percentage of rent, mostly from ChatGPT and Claude. The figures ran from 4% to 12.9%. The general ranges differed between answers, for example 8 to 10%, 8 to 12% and 4 to 10% of monthly rent."),
         ("Which AI engine quotes fees most often?",
          "ChatGPT and Claude, mainly on property management, with 7 answers each. Gemini quoted a property management fee in 4 answers and Google AI Mode in 2. Perplexity quoted no fee percentage in any of its 120 answers."),
         ("Are the fees AI engines quote correct?",
          "This study did not check. It counts what the engines wrote. Several figures were one company's own rate set against a typical range, so a buyer may read your competitor's price next to your name, or a range that does not match yours.")],
    related=[("/bg-109.html", "BG-109", "How Often AI Engines Give a Street Address or Phone Number for the Firms They Name",
              "The same 591 answers, read for addresses, phone numbers and links."),
             ("/bg-108.html", "BG-108", "How Often AI Engines Quote Star Ratings When They Recommend Local Firms",
              "The same 591 answers, read for ratings and review counts."),
             ("/ai-visibility-for-law-firms.html", "Law firms", "AI Visibility for Law Firms",
              "What these answers mean for a personal injury or immigration practice.")],
    cta_h="See what AI engines say about your firm",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-110.png",
        kicker="BG-110 · Original Research",
        lines=[[("Fees in the", "w")], [("AI Answer", "g")]],
        sub=["591 answers to local buyer questions,",
             "20 US cities, 5 engines."],
        stats=[("25 of 591", "answers quoted a fee percentage", "BrandGEO, 20 US cities"),
               ("20 of 99", "property management answers did", "same questions"),
               ("3 of 98", "personal injury answers did", "same questions"),
               ("0 of 120", "Perplexity answers did", "all 5 question types"),],
        footer="How Much, or Only How",
    ),
    body="""  <p>Price is one of the first things a buyer wants to know, and one of the last things a firm puts on its website. So when a buyer asks an AI engine for a personal injury lawyer or a property manager, what does the answer say about money? We read the same 591 answers from our 20 city study for fees.</p>

  <p><strong>The engines explain how firms charge far more often than they say how much.</strong> 64 of 98 personal injury answers mentioned contingency fees, and 3 gave a percentage. Across all 591 answers, 25 quoted a fee percentage, and 20 of those were about property management, the one profession where a number shows up regularly. Perplexity quoted none.</p>

  <div class="callout">
    <div class="callout-label">How this was measured, and what it cannot tell you</div>
    <p>We asked six local buyer questions in each of 20 US cities: a personal injury lawyer, real estate agents for a home buyer, a property management company, an immigration lawyer, and two questions specific to that city's economy. ChatGPT, Claude, Gemini, Perplexity and Google AI Mode answered each one on July 24 and 25, 2026, and 591 answers came back usable.</p>
    <p>We searched the answer text for fee words (contingency, commission, management fee, leasing fee, flat fee, free consultation) and for percentages near them, then read every percentage match by hand and dropped the ones that were not fees, such as a rent collection rate or a share of happy clients. We did not check whether any fee was correct, and we name no firm. Google AI Mode answers include page text from the sources they cite, and our stored copy of a Claude answer stops at about 2,500 characters. We report what the engines wrote, not why, and one collection run in July is not a statement about other days.</p>
  </div>

  <h2>Personal injury: the model, almost never the rate</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Engine</th><th>Answers</th><th>Mentioned contingency</th><th>Free consultation</th><th>No win, no fee wording</th><th>Gave a percentage</th></tr></thead>
    <tbody>
      <tr><td>Google AI Mode</td><td>18</td><td>16</td><td>14</td><td>11</td><td>0</td></tr>
      <tr><td>Claude</td><td>20</td><td>14</td><td>16</td><td>7</td><td>2</td></tr>
      <tr><td>Gemini</td><td>20</td><td>13</td><td>20</td><td>6</td><td>0</td></tr>
      <tr><td>ChatGPT</td><td>20</td><td>13</td><td>9</td><td>0</td><td>1</td></tr>
      <tr><td>Perplexity</td><td>20</td><td>8</td><td>4</td><td>0</td><td>0</td></tr>
      <tr><td><strong>All five</strong></td><td>98</td><td>64 (65%)</td><td>63 (64%)</td><td>24</td><td>3</td></tr>
    </tbody>
  </table>
  </div>

  <p>Two thirds of the answers told the buyer that an injury lawyer is paid out of the settlement, and Gemini mentioned a free consultation in all 20. The rate itself came up three times. ChatGPT gave a general range of about a third to 40%. Claude, twice, set one firm's discounted rate against a standard of about a third. What the answers did quote, often and in dollars, was what firms had won for clients: settlement and verdict totals in the millions and billions.</p>

  <h2>Property management: the one place numbers appear</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Engine</th><th>Answers</th><th>Quoted a management fee percentage</th><th>Mentioned a leasing or placement fee</th><th>Mentioned a flat fee</th></tr></thead>
    <tbody>
      <tr><td>ChatGPT</td><td>20</td><td>7</td><td>19</td><td>6</td></tr>
      <tr><td>Claude</td><td>20</td><td>7</td><td>1</td><td>6</td></tr>
      <tr><td>Gemini</td><td>20</td><td>4</td><td>5</td><td>8</td></tr>
      <tr><td>Google AI Mode</td><td>19</td><td>2</td><td>3</td><td>8</td></tr>
      <tr><td>Perplexity</td><td>20</td><td>0</td><td>0</td><td>2</td></tr>
      <tr><td><strong>All five</strong></td><td>99</td><td>20 (20%)</td><td>28</td><td>30</td></tr>
    </tbody>
  </table>
  </div>

  <p>The general ranges overlapped: 8 to 10% of monthly rent in several ChatGPT answers, 8 to 12% in ChatGPT and Claude, 7 to 12% and 4 to 10% in Gemini, 6 to 12% or a flat monthly amount in Google AI Mode. Single company rates ran from 5% to 12.9%. ChatGPT also built a fee checklist into almost every answer: in 19 of 20 it warned about a leasing or placement fee, often put at half to a full month's rent, and in several it asked about a markup on repairs.</p>

  <p>So a landlord asking for a property manager often gets a price frame before any company name, and sometimes a named company's rate beside a typical range. If your rate is in that answer, the buyer compares it there.</p>

  <h2>Real estate: a question to ask, not a rate</h2>

  <p>Real estate answers mentioned commission in 24 of 98, and only 2 gave a percentage. What stood out was ChatGPT: in 15 of its 20 answers it told the buyer to ask how the buyer's agent is paid, or what compensation agreement the agent uses, and several of those answers said the rules on buyer agent pay had changed nationally. No other engine raised the question. Claude used the word commission to say that agents work on commission, so time in the business tells you something.</p>

  <h2>Immigration: flat fee or hourly</h2>

  <p>No immigration answer quoted a percentage, which fits how that work is billed. 23 of 98 answers raised flat fee or hourly billing, 15 of them from ChatGPT, nearly always as a question for the buyer to put to the lawyer. 13 mentioned a free consultation and 4 a paid one; Google AI Mode gave a consultation price in dollars in 2. The city-specific questions brought no fee percentage at all.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>If you manage property, assume the buyer reads a fee range in the AI answer before reading your name, and make your own fee easy to find and easy to compare. If you are a lawyer or an agent, the answers mostly hand the buyer questions to ask about money. Answer those questions on your site in plain words: how you are paid, whether the first meeting is free, what a flat fee covers.</p>
    <p>This study cannot say that publishing a price gets you recommended. It shows what the buyer is told about money when you are, and which engine says it.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-111", bid="BG-111", date="2026-11-04", date_label="November 4, 2026", read=6,
    tags=["Original Research", "US Cities", "Engine Behavior"],
    title="How Often AI Engines Tell Buyers to Check a Firm Before Hiring It",
    h1="How Often AI Engines Tell Buyers <em>to Check a Firm First</em>",
    h1_plain="How Often AI Engines Tell Buyers to Check a Firm First",
    subtitle="We read 591 AI answers to local buyer questions across 20 US cities for advice on vetting the firms they name. ChatGPT gave that advice in 83 of its 120 answers. Google AI Mode gave it in 8.",
    meta_desc="In 591 AI answers across 20 US cities, ChatGPT told the buyer to verify a license, read reviews, interview several firms or ask set questions in 83 of 120 answers. Claude did in 16, Perplexity in 9, Google AI Mode in 8.",
    og_desc="AI engines differ sharply on whether they tell buyers to vet the firms they recommend. ChatGPT did in 69% of answers, Google AI Mode in 7%. ChatGPT wrote 30 of the 39 answers that said to check a license or bar record.",
    ld_desc="Original BrandGEO research counting buyer due-diligence advice (license checks, review checks, interviewing several firms, questions to ask) in 591 answers from ChatGPT, Claude, Gemini, Perplexity and Google AI Mode to local professional-services questions across 20 US cities.",
    keywords="ai engines due diligence advice, chatgpt verify lawyer license, ai recommendations check reviews, ai interview several agents, how ai engines hedge recommendations, ai answer buyer advice",
    about=["AI Visibility Research", "Engine Behavior", "Professional Services", "Local Search"],
    findings=[("83 of 120", "ChatGPT answers told the buyer how to vet the firms it named"),
              ("8 of 111", "Google AI Mode answers did the same"),
              ("30 of 39", "answers that said to check a license or bar record came from ChatGPT"),
              ("21", "Gemini answers told the buyer to interview several firms or agents")],
    faq=[("Do AI engines tell buyers to check a firm before hiring it?",
          "Some do, much more than others. Across 591 answers in 20 US cities, 145 gave the buyer at least one vetting step: check a license or bar record, read reviews, interview several firms, or ask a set of questions. ChatGPT gave one in 83 of its 120 answers, Google AI Mode in 8 of 111."),
         ("Which AI engine is most likely to tell a buyer to verify a license?",
          "ChatGPT. 39 answers told the buyer to check a license, bar status, discipline record or credential, and 30 of them were ChatGPT answers. Immigration questions drew the most of these, 18 of the 39."),
         ("What vetting advice does Gemini give?",
          "Mostly to interview more than one professional before choosing. 21 Gemini answers said so, often as interview 2 to 3 agents, and 14 told the buyer to check reviews. Gemini rarely listed questions to ask, 3 answers out of 120."),
         ("Does this advice affect which firms get recommended?",
          "This study cannot say. It counts what the engines wrote around the firms they named. It shows that a buyer reading a ChatGPT answer is often told to check your license, your reviews and your answers to set questions before calling you.")],
    related=[("/bg-110.html", "BG-110", "What Fees AI Engines Quote When They Recommend Lawyers, Agents and Property Managers",
              "The same 591 answers, read for fees and fee percentages."),
             ("/bg-108.html", "BG-108", "How Often AI Engines Quote Star Ratings When They Recommend Local Firms",
              "The same 591 answers, read for ratings and review counts."),
             ("/bg-107.html", "BG-107", "When an AI Engine Names No One: 15 Answers With No Firm in Them",
              "The answers that gave the buyer advice instead of names.")],
    cta_h="See what AI engines say about your firm",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-111.png",
        kicker="BG-111 · Original Research",
        lines=[[("Check Them", "w")], [("First", "g")]],
        sub=["591 answers to local buyer questions,",
             "20 US cities, 5 engines."],
        stats=[("83 of 120", "ChatGPT answers gave vetting advice", "BrandGEO, 20 US cities"),
               ("29 of 120", "Gemini answers did", "same questions"),
               ("16 of 120", "Claude answers did", "same questions"),
               ("8 of 111", "Google AI Mode answers did", "same questions"),],
        footer="Advice Around the Names",
    ),
    body="""  <p>An AI answer to "who is the best immigration lawyer in my city" does two things. It names firms, and sometimes it tells the buyer what to do before calling any of them: check the license, read the reviews, talk to more than one. That second part is advice about you, written next to your name. We read the same 591 answers from our 20 city study for it.</p>

  <p><strong>The engines split sharply.</strong> ChatGPT gave the buyer at least one vetting step in 83 of its 120 answers (69%). Gemini did in 29, Claude in 16, Perplexity in 9 and Google AI Mode in 8 of 111. ChatGPT wrote 30 of the 39 answers that told the buyer to check a license or bar record.</p>

  <div class="callout">
    <div class="callout-label">How this was measured, and what it cannot tell you</div>
    <p>We asked six local buyer questions in each of 20 US cities: a personal injury lawyer, real estate agents for a home buyer, a property management company, an immigration lawyer, and two questions specific to that city's economy. ChatGPT, Claude, Gemini, Perplexity and Google AI Mode answered each one on July 24 and 25, 2026, and 591 answers came back usable.</p>
    <p>We searched the answer text for four kinds of advice aimed at the buyer: check a license, bar record, discipline history or credential; check or read reviews or references; interview or compare two, three or several firms; and ask the firm set questions. We read samples of every kind by hand and tightened the patterns until descriptive uses ("verified reviews") and phone numbers dropped out. Some false matches remain, mostly where Google AI Mode answers include text from the pages they cite, such as a firm's own "read our reviews". Our stored copy of a Claude answer stops at about 2,500 characters, so advice at the end of a long Claude answer is missed. We report what the engines wrote, not why, and one collection run in July is not a statement about other days.</p>
  </div>

  <h2>Who tells the buyer to check</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Engine</th><th>Answers</th><th>Check a license or bar record</th><th>Check reviews</th><th>Interview several</th><th>Questions to ask</th><th>Any of these</th></tr></thead>
    <tbody>
      <tr><td>ChatGPT</td><td>120</td><td>30</td><td>16</td><td>30</td><td>66</td><td>83 (69%)</td></tr>
      <tr><td>Gemini</td><td>120</td><td>4</td><td>14</td><td>21</td><td>3</td><td>29 (24%)</td></tr>
      <tr><td>Claude</td><td>120</td><td>1</td><td>7</td><td>2</td><td>8</td><td>16 (13%)</td></tr>
      <tr><td>Perplexity</td><td>120</td><td>2</td><td>1</td><td>2</td><td>7</td><td>9 (8%)</td></tr>
      <tr><td>Google AI Mode</td><td>111</td><td>2</td><td>3</td><td>3</td><td>3</td><td>8 (7%)</td></tr>
      <tr><td><strong>All five</strong></td><td>591</td><td>39</td><td>41</td><td>58</td><td>87</td><td>145 (25%)</td></tr>
    </tbody>
  </table>
  </div>

  <p>ChatGPT's typical answer ends with a short checklist. It tells the buyer to ask each lawyer whether they have handled this exact type of case, to ask each property manager for the management fee, leasing fee and repair markup, and to ask each agent how many buyer transactions they closed last year. In 66 of its 120 answers it gave questions like these. In 30 it told the buyer to verify a license or discipline record with the state bar or the licensing board. 14 answers across all engines combined three or more of the four kinds of advice, and 8 of those were ChatGPT.</p>

  <p>Gemini's advice is narrower. Its most common line is to interview two or three agents before choosing, which it wrote in 21 answers, most of them about real estate. It told the buyer to check reviews in 14. It almost never listed questions to ask.</p>

  <p>Claude, Perplexity and Google AI Mode mostly name firms and stop. When Claude adds advice, it is usually to check reviews on Google, Yelp or Avvo, or to book free consultations. Perplexity's advice often comes in a different setting: in 19 of its answers it said it had no search results to work from, and some of those offered questions to ask in place of names, the pattern we covered in BG-107.</p>

  <h2>By profession</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Question</th><th>Answers</th><th>Any vetting advice</th><th>Check a license or bar record</th><th>ChatGPT answers with advice</th></tr></thead>
    <tbody>
      <tr><td>Real estate agents</td><td>98</td><td>53</td><td>3</td><td>19 of 20</td></tr>
      <tr><td>Property management</td><td>99</td><td>27</td><td>5</td><td>19 of 20</td></tr>
      <tr><td>Immigration lawyer</td><td>98</td><td>25</td><td>18</td><td>18 of 20</td></tr>
      <tr><td>Personal injury lawyer</td><td>98</td><td>24</td><td>9</td><td>14 of 20</td></tr>
      <tr><td>City-specific questions</td><td>198</td><td>16</td><td>4</td><td>13 of 40</td></tr>
    </tbody>
  </table>
  </div>

  <p>Real estate drew the most advice, because Gemini added its "interview two or three agents" line there as well as ChatGPT's checklist. Immigration drew the most license checks: 18 of the 39 answers that told the buyer to verify a license or bar record were about immigration lawyers. On the four professional questions, ChatGPT gave vetting advice in 70 of its 80 answers. On the city-specific questions, where the buyer asked about a local business sector, every engine gave less.</p>

  <h2>What the buyer reads next to your name</h2>

  <p>When ChatGPT names your firm, the same answer often tells the buyer to look up your license, read your recent reviews and put a list of questions to you before deciding. When Google AI Mode names your firm, the buyer usually gets names and descriptions and nothing more. The same firm can be presented as a finished recommendation in one engine and as a candidate to check in another.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>Make the checks the answers suggest easy to pass. Keep your license or bar number and your admission details on your site where a buyer can find them. Keep recent reviews on the profiles buyers are sent to. And answer the usual checklist questions in plain words on your site: what cases you handle, how many transactions you closed last year, what you charge for leasing and repairs.</p>
    <p>This study cannot say that doing so gets you recommended. It shows what a buyer is told to check after an engine names you, and which engine tells them.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-112", bid="BG-112", date="2026-11-05", date_label="November 5, 2026", read=6,
    tags=["Original Research", "US Cities", "Engine Behavior"],
    title="The Facts AI Engines Attach to the Local Firms They Recommend",
    h1="The <em>Facts AI Engines Attach</em> to the Local Firms They Recommend",
    h1_plain="The Facts AI Engines Attach to the Local Firms They Recommend",
    subtitle="We read 591 AI answers to local buyer questions across 20 US cities for the plain facts written next to firm names. Years in business came up in 269 of them. Each profession had its own kind of proof, and Perplexity gave almost none.",
    meta_desc="In 591 AI answers across 20 US cities, 269 said how long a firm has operated. Injury firms were described in dollars recovered, agents in sales counts. Claude stated such facts in 96 of 120 answers, Perplexity in 9.",
    og_desc="AI engines back local recommendations with plain facts: years in business in 269 of 591 answers, dollars recovered for injury firms, sales counts for agents, ownership for property managers. Perplexity gave almost none.",
    ld_desc="Original BrandGEO research counting the firm facts (years in business, founding year, dollar track record, sales and unit counts, board certification, ownership) that ChatGPT, Claude, Gemini, Perplexity and Google AI Mode wrote next to the firms they named in 591 answers to local professional-services questions across 20 US cities.",
    keywords="what ai engines say about law firms, ai recommendations years of experience, chatgpt lawyer credentials, board certified lawyer ai search, ai real estate agent sales record, how ai describes local businesses, ai visibility firm facts",
    about=["AI Visibility Research", "Engine Behavior", "Professional Services", "Local Search"],
    findings=[("269 of 591", "answers said how long a firm has operated, as a number of years or a founding year"),
              ("51 of 98", "personal injury answers quoted a dollar figure for verdicts, settlements or money recovered"),
              ("46 of 98", "real estate answers quoted a count of sales, transactions or clients"),
              ("96 vs 9", "Claude answers with at least one such fact against Perplexity answers, out of 120 each")],
    faq=[("What facts do AI engines give about the firms they recommend?",
          "Mostly how long the firm has been around. Across 591 answers in 20 US cities, 329 stated at least one plain fact about a firm: 269 gave years of experience or a founding year, 145 a track record in dollars or counts, 58 who owns the firm, and 42 a board certification."),
         ("Which credentials do AI engines mention for lawyers?",
          "For personal injury lawyers, money: 51 of 98 answers quoted verdicts, settlements or a total recovered, and 29 of those included a figure in the billions. For immigration lawyers, 53 of 98 answers gave years of practice or a founding year, 24 said board certified and 6 mentioned a former judge, prosecutor or officer on the team."),
         ("What do AI engines say about real estate agents and property managers?",
          "Agents are described in counts: 46 of 98 answers quoted sales, transactions or clients helped, 32 quoted sales volume in dollars and 25 used a top 1% style claim. Property managers are described by tenure (55 of 99 answers), ownership such as family owned or locally owned (32) and the number of units or doors they manage (28)."),
         ("Does publishing these facts make AI engines recommend my firm?",
          "This study cannot say. It counts what the engines wrote next to the firms they named, not why those firms were picked, and we did not check whether the facts were true. It shows which kind of fact an engine repeats in your category, and which engines repeat one at all.")],
    related=[("/bg-106.html", "BG-106", "The Directories AI Engines Name When They Recommend Local Professionals",
              "The same 591 answers, read for directory badges and review sites."),
             ("/bg-108.html", "BG-108", "How Often AI Engines Quote Star Ratings When They Recommend Local Firms",
              "The same 591 answers, read for ratings and review counts."),
             ("/bg-111.html", "BG-111", "How Often AI Engines Tell Buyers to Check a Firm Before Hiring It",
              "The advice engines give the buyer around the names.")],
    cta_h="See which facts AI engines repeat about your firm",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-112.png",
        kicker="BG-112 · Original Research",
        lines=[[("The Proof", "w")], [("Engines Give", "g")]],
        sub=["591 answers to local buyer questions,",
             "20 US cities, 5 engines."],
        stats=[("269", "answers said how long a firm has operated", "of 591, BrandGEO"),
               ("51 of 98", "injury answers quoted dollars recovered", "98 answers, 5 engines"),
               ("46 of 98", "agent answers quoted sales counts", "98 answers, 5 engines"),
               ("96 vs 9", "Claude vs Perplexity answers with a fact", "120 answers each"),],
        footer="What Backs the Names",
    ),
    body="""  <p>When an AI engine recommends a personal injury firm or a property manager, it usually writes something next to the name to back the pick. Sometimes that is a directory badge, which we counted in BG-106, or a star rating, which we counted in BG-108. Often it is a plain fact about the firm: how long it has been open, how much money it has recovered, how many homes it has sold. We read the same 591 answers from our 20 city study for those facts.</p>

  <p><strong>329 of the 591 answers (56%) stated at least one.</strong> How long a firm has operated came up in 269 answers, more than any other kind of fact we counted. After that, each profession had its own kind of proof. The engines differed even more than the professions did: Claude stated a fact in 96 of its 120 answers, Perplexity in 9.</p>

  <div class="callout">
    <div class="callout-label">How this was measured, and what it cannot tell you</div>
    <p>We asked six local buyer questions in each of 20 US cities: a personal injury lawyer, real estate agents for a home buyer, a property management company, an immigration lawyer, and two questions specific to that city's economy. ChatGPT, Claude, Gemini, Perplexity and Google AI Mode answered each one on July 24 and 25, 2026, and 591 answers came back usable.</p>
    <p>We searched the answer text for five kinds of fact: tenure (a number of years, or a founding year), track record (a dollar figure in millions or billions tied to verdicts, settlements or sales, or a count of sales, transactions, units, cases or clients), board certification, ownership (family, locally, veteran, woman or minority owned) and a former judge, prosecutor or officer on the team. We read about 250 matched passages by hand and tightened the patterns until award streaks ("five years in a row"), filing deadlines, home price ranges and lobbying revenue dropped out. Some false matches remain, and vaguer wording such as "decades of experience" is not counted. Our stored copy of a Claude answer is cut short, at under 3,800 characters, so facts late in a long Claude answer are missed. We count what the engines wrote. We did not check whether any of it is true, and we cannot say why an engine picked a firm.</p>
  </div>

  <h2>What gets written next to a name</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Kind of fact</th><th>Answers (of 591)</th><th>Where it showed up</th></tr></thead>
    <tbody>
      <tr><td>Tenure: years of experience or a founding year</td><td>269</td><td>All five question types, all 20 cities</td></tr>
      <tr><td>Track record in numbers: dollars or counts</td><td>145</td><td>Real estate 54, personal injury 53</td></tr>
      <tr><td>Ownership: family, locally, veteran or woman owned</td><td>58</td><td>Property management 32</td></tr>
      <tr><td>Board certification</td><td>42</td><td>Immigration 24, personal injury 14</td></tr>
      <tr><td>A former judge, prosecutor or officer on the team</td><td>11</td><td>Immigration 6</td></tr>
      <tr><td><strong>Any of these</strong></td><td>329</td><td>56% of answers</td></tr>
    </tbody>
  </table>
  </div>

  <p>Tenure came in two forms. 239 answers gave a number of years, such as "over 30 years of experience", and 110 gave a founding year, with some answers doing both. The numbers are large: the median figure quoted was 30 years, and only 9 of the 458 figures we found were under 10. 48 answers quoted combined or collective years, where a firm adds up the careers of its people. 28 answers quoted a figure of 100 years or more, and 22 of those used the word combined or collective.</p>

  <h2>Each profession has its own proof</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Question</th><th>Answers</th><th>Tenure</th><th>Dollar figure</th><th>Count of sales, units or cases</th><th>Board certified</th><th>Ownership</th><th>Any fact</th></tr></thead>
    <tbody>
      <tr><td>Personal injury lawyer</td><td>98</td><td>58</td><td>51</td><td>14</td><td>14</td><td>4</td><td>67</td></tr>
      <tr><td>Real estate agents</td><td>98</td><td>40</td><td>32</td><td>46</td><td>1</td><td>5</td><td>63</td></tr>
      <tr><td>Property management</td><td>99</td><td>55</td><td>0</td><td>28</td><td>0</td><td>32</td><td>67</td></tr>
      <tr><td>Immigration lawyer</td><td>98</td><td>53</td><td>0</td><td>1</td><td>24</td><td>3</td><td>59</td></tr>
      <tr><td>City-specific questions</td><td>198</td><td>63</td><td>5</td><td>4</td><td>3</td><td>14</td><td>73</td></tr>
    </tbody>
  </table>
  </div>

  <p><strong>Personal injury firms are described in dollars.</strong> 51 of 98 answers quoted a verdict, a settlement or a total recovered for clients, and 29 of those included a figure in the billions. Claude did this in 18 of its 20 personal injury answers, Google AI Mode in 15 of 18 and Gemini in 13 of 20. ChatGPT did in 3 and Perplexity in 2.</p>

  <p><strong>Real estate agents are described in counts.</strong> 46 of 98 answers quoted a count of sales, transactions, homes sold or clients helped, and 32 quoted sales volume in dollars. 25 used a "top 1%" style claim, 12 of them Claude answers.</p>

  <p><strong>Property managers are described by who they are.</strong> 55 of 99 answers gave tenure, 32 gave ownership (family owned in 17, locally owned in 13, veteran owned in 5) and 28 gave the number of units, doors or properties under management. None quoted a dollar track record.</p>

  <p><strong>Immigration lawyers are described by qualification.</strong> 53 of 98 answers gave years of practice or a founding year, 24 said board certified, and 6 mentioned a former judge, prosecutor or immigration officer on the team. No answer quoted dollars and one quoted a case count.</p>

  <h2>Board certification showed up in nine cities</h2>

  <p>All 42 answers that described a lawyer or firm as board certified came from 9 of the 20 cities, and 33 of them from the five Texas and Florida cities in the study: Houston, Dallas, San Antonio, Miami and Tampa. 13 of those answers also named the Texas Board of Legal Specialization and 8 named The Florida Bar. In the other 11 cities no answer described a lawyer that way.</p>

  <h2>The award names we looked for were rare</h2>

  <p>We also searched for four award names. An AV rating from Martindale appeared in 20 answers, a "Top 100" list of some kind in 21, the Million Dollar Advocates Forum in 8 and the Inc. 5000 in 2. Together, 45 answers named at least one of the four, against 269 that stated tenure, and only 7 answers carried one of these awards with no plain fact beside it. Directory recognitions are a separate matter: Super Lawyers alone appeared in 125 answers, as we reported in BG-106.</p>

  <h2>By engine</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Engine</th><th>Answers</th><th>Tenure</th><th>Track record</th><th>Any fact</th><th>Two or more kinds</th></tr></thead>
    <tbody>
      <tr><td>Claude</td><td>120</td><td>80</td><td>46</td><td>96 (80%)</td><td>45</td></tr>
      <tr><td>Google AI Mode</td><td>111</td><td>73</td><td>37</td><td>87 (78%)</td><td>46</td></tr>
      <tr><td>Gemini</td><td>120</td><td>84</td><td>40</td><td>89 (74%)</td><td>53</td></tr>
      <tr><td>ChatGPT</td><td>120</td><td>26</td><td>19</td><td>48 (40%)</td><td>17</td></tr>
      <tr><td>Perplexity</td><td>120</td><td>6</td><td>3</td><td>9 (8%)</td><td>1</td></tr>
    </tbody>
  </table>
  </div>

  <p>Claude, Google AI Mode and Gemini stated at least one fact in about three answers out of four. On the four professional questions the counts were higher: Claude in 75 of 80 answers, Gemini in 71 of 80 and Google AI Mode in 63 of 73, against 38 of 80 for ChatGPT and 9 of 80 for Perplexity.</p>

  <p>ChatGPT did in 48 of its 120 answers, although its stored answers were longer than Claude's or Gemini's (a median near 4,700 characters against about 3,100 and 3,200). In BG-111 it was the engine that most often told the buyer how to vet a firm, in 83 of 120 answers.</p>

  <p>Perplexity stated a fact in 9 answers, and in none of its 40 answers to the city-specific questions. Its answers were the shortest we stored, a median near 1,300 characters. In 19 of them it said it had no search results to work from.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>State your own facts in plain words where they are easy to find: the year you opened, the years your people have practiced, and the numbers your profession is described by. For an injury firm that is money recovered. For an agent it is homes sold, and over what period. For a property manager it is units under management and who owns the company. For an immigration lawyer it is board certification, where your state offers it.</p>
    <p>Keep the same numbers on your directory and portal profiles. In BG-106, 390 of these 591 answers named a third-party platform. This study cannot say that publishing these facts gets you recommended. It shows what kind of fact an engine writes next to a firm's name in your category, and which engines write one at all.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-113", bid="BG-113", date="2026-11-06", date_label="November 6, 2026", read=6,
    tags=["Original Research", "US Cities", "Property Management"],
    title="How Often AI Engines Put a National Brand Next to Local Property Managers",
    h1="How Often AI Engines Put a <em>National Brand</em> Next to Local Property Managers",
    h1_plain="How Often AI Engines Put a National Brand Next to Local Property Managers",
    subtitle="We read 99 AI answers to property management questions in 20 US cities. 63 of them named at least one national brand next to the local firms. One franchise name accounted for most of it.",
    meta_desc="In 99 AI answers about property managers in 20 US cities, 63 named a national brand. Real Property Management came up in 42, Mynd and Evernest in 17 each. Perplexity named one in 15 of 20 answers, ChatGPT in 10.",
    og_desc="63 of 99 AI answers about property managers named a national brand next to the local firms. Real Property Management alone came up in 42. Perplexity did it in 15 of 20 answers, ChatGPT in 10.",
    ld_desc="Original BrandGEO research counting how often ChatGPT, Claude, Gemini, Perplexity and Google AI Mode named a national property management brand (Real Property Management, Mynd, Evernest, FirstService, Greystar, Associa, Renters Warehouse) in 99 answers to a property management question across 20 US cities.",
    keywords="ai property management recommendations, chatgpt property manager national brand, local property management ai search, real property management ai visibility, mynd evernest ai answers, local vs national property manager ai",
    about=["AI Visibility Research", "Property Management", "Local Search", "Engine Behavior"],
    findings=[("63 of 99", "property management answers named at least one national brand next to the local firms"),
              ("42 of 99", "named Real Property Management, the most common brand by a wide margin"),
              ("17 of 20", "cities had at least one answer naming a national brand; 3 cities had none"),
              ("15 vs 10", "Perplexity answers against ChatGPT answers naming one, out of 20 each")],
    faq=[("Do AI engines recommend national property management brands or local ones?",
          "Both, in the same answer. Of 99 answers to a property management question across 20 US cities, 63 named at least one national brand from our list, and 36 named none. Most answers still named local firms beside the brand."),
         ("Which national property management brand do AI engines name most?",
          "Real Property Management, a franchise name that is usually followed by a city, appeared in 42 of 99 answers. Mynd and Evernest each appeared in 17, FirstService in 6, Greystar in 3, Renters Warehouse in 2 and Associa in 1."),
         ("Does every engine name national property managers equally?",
          "No. Perplexity named one in 15 of 20 answers, Gemini and Google AI Mode in 13 of 20 and 13 of 19, Claude in 12 of 20 and ChatGPT in 10 of 20. With about 20 answers per engine, treat gaps of a few answers as small."),
         ("Does this study show why an engine names a national brand?",
          "No. It counts what the engines wrote. It does not show why a brand was picked, whether it is a ranking factor, or whether the brand has a real office in that city.")],
    related=[("/bg-106.html", "BG-106", "The Directories AI Engines Name When They Recommend Local Professionals",
              "The same answers, read for directory and review sites."),
             ("/bg-110.html", "BG-110", "What Fees AI Engines Quote When They Recommend Lawyers, Agents and Property Managers",
              "The fees engines quoted for property management."),
             ("/bg-112.html", "BG-112", "The Facts AI Engines Attach to the Local Firms They Recommend",
              "Ownership, tenure and units managed, from the same answers.")],
    cta_h="See whether AI engines name you or a national brand",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-113.png",
        kicker="BG-113 · Original Research",
        lines=[[("National Brands", "w")], [("Beside Local Firms", "g")]],
        sub=["99 property management answers,",
             "20 US cities, 5 engines."],
        stats=[("63 of 99", "answers named a national brand", "BrandGEO, July 2026"),
               ("42", "named Real Property Management", "of 99 answers"),
               ("17 of 20", "cities had at least one such answer", "3 cities had none"),
               ("15 vs 10", "Perplexity vs ChatGPT, answers with one", "20 answers each"),],
        footer="Local Firm or National Name",
    ),
    body="""  <p>Ask an AI engine for the best property management company in your city and you get a short list. We wanted to know how many of those lists put a national brand next to the local firms. A landlord comparing the list sees one set of names. A local manager reading it learns whether the competition includes a franchise with a marketing budget.</p>

  <p><strong>63 of 99 answers (64%) named at least one national brand.</strong> 36 named none from our list. The count is dominated by one name: Real Property Management, a franchise whose offices carry a city after the brand, appeared in 42 answers. The next two brands appeared in 17 answers each.</p>

  <div class="callout">
    <div class="callout-label">How this was measured, and what it cannot tell you</div>
    <p>We asked one property management question in each of 20 US cities, and ChatGPT, Claude, Gemini, Perplexity and Google AI Mode answered it on July 24 and 25, 2026. 99 usable answers came back (one Google AI Mode answer was not usable). We searched the answer text, with links removed, for seven national names: Real Property Management, Mynd, Evernest, FirstService, Greystar, Associa and Renters Warehouse. We also looked for Invitation Homes and Progress Residential and found neither.</p>
    <p>We read 45 matched passages by hand. Two hits were false and are removed: a truncated name that only looked like Associa, and an answer that mentioned Belong only as a site that publishes roundups. Belong is a rental management company that also publishes lists, so it is left out of every count here. The list is ours and short. Other national or regional operators exist and are not counted, so the real share is higher. Stored Claude answers are cut at under 3,800 characters and Google AI Mode answers at 10,000, so brands late in a long answer are missed. We count what the engines wrote. We did not check whether a brand has an office in the city, and we cannot say why an engine named it.</p>
  </div>

  <h2>Which brands came up</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Brand</th><th>Answers (of 99)</th></tr></thead>
    <tbody>
      <tr><td>Real Property Management</td><td>42</td></tr>
      <tr><td>Mynd</td><td>17</td></tr>
      <tr><td>Evernest</td><td>17</td></tr>
      <tr><td>FirstService</td><td>6</td></tr>
      <tr><td>Greystar</td><td>3</td></tr>
      <tr><td>Renters Warehouse</td><td>2</td></tr>
      <tr><td>Associa</td><td>1</td></tr>
      <tr><td><strong>At least one of these</strong></td><td>63</td></tr>
    </tbody>
  </table>
  </div>

  <p>Most answers that named a national brand named only one: 42 named one brand, 17 named two and 4 named three. In the 20 passages we read for the three biggest names, each one recommended the brand as a manager, not as a passing word. The wording was often a city office, such as the franchise name followed by a city or a metro area.</p>

  <p>Two of the smaller names came with a different job. Where ChatGPT named FirstService or Greystar, it described them as large operators for condo towers, associations and apartment buildings. A landlord with a single rental house was not necessarily being pointed to them.</p>

  <h2>By engine</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Engine</th><th>Answers</th><th>Named a national brand</th><th>Real Property Management</th><th>Mynd</th><th>Evernest</th></tr></thead>
    <tbody>
      <tr><td>Perplexity</td><td>20</td><td>15</td><td>12</td><td>1</td><td>5</td></tr>
      <tr><td>Gemini</td><td>20</td><td>13</td><td>9</td><td>7</td><td>5</td></tr>
      <tr><td>Google AI Mode</td><td>19</td><td>13</td><td>10</td><td>4</td><td>3</td></tr>
      <tr><td>Claude</td><td>20</td><td>12</td><td>4</td><td>4</td><td>2</td></tr>
      <tr><td>ChatGPT</td><td>20</td><td>10</td><td>7</td><td>1</td><td>2</td></tr>
    </tbody>
  </table>
  </div>

  <p>The spread between engines is five answers, from 10 of 20 to 15 of 20. With about 20 answers per engine that is a small gap, and we would not build a plan on it. The brand mix is clearer. Perplexity leaned on the franchise name (12 answers) and rarely named Mynd (1). Gemini spread its picks, with Mynd in 7 answers, more than any other engine. Claude named the franchise in 4 answers, fewer than the others.</p>

  <h2>The 36 answers with none of the seven</h2>

  <p>36 answers named none of our seven brands: ChatGPT 10, Claude 8, Gemini 7, Google AI Mode 6 and Perplexity 5. These are not necessarily all local lists. Our brand list is short, so an answer in this group may still name a regional or national operator we did not search for. What we can say is that in these 36 answers, none of the seven names we counted came up, and that a local firm competing for the same question did not face them.</p>

  <p>One detail on the franchise name matters for local managers. Real Property Management is a national network, but the answers usually wrote it with a city or a metro area, and often listed it as one entry among several in a numbered or bulleted list. To a reader it looks like another local company. Counting the brand, as we did, is the only way to see how common that is.</p>

  <h2>By city</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Answers in the city naming a national brand (of 5)</th><th>Cities</th></tr></thead>
    <tbody>
      <tr><td>5</td><td>4</td></tr>
      <tr><td>4</td><td>7</td></tr>
      <tr><td>3</td><td>4</td></tr>
      <tr><td>2</td><td>1</td></tr>
      <tr><td>1</td><td>1</td></tr>
      <tr><td>0</td><td>3</td></tr>
    </tbody>
  </table>
  </div>

  <p>The brands are not spread evenly. In 11 of the 20 cities, at least four of the five answers named a national brand from our list. In 3 cities none did, so no engine put one of our seven names in the answer. In one more city only one answer did. For a local manager, the practical question is which of these two kinds of city you work in.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>If you manage property locally, expect a national or franchise name to appear next to yours in about two answers out of three. Search your own city on the five engines and see which names sit beside you. The brand does not need to be large in your city to be listed.</p>
    <p>Then give the engines something specific that a franchise page does not carry: who owns the company, how long you have managed rentals in the city, how many homes you manage, and what you charge. BG-112 found that tenure, ownership and units under management were the facts engines most often wrote next to property managers. This study cannot say that publishing them keeps a national name off the list. It shows how often the name is there.</p>
  </div>""",
))


ARTICLES_DAILY.append(dict(
    slug="bg-114", bid="BG-114", date="2026-11-07", date_label="November 7, 2026", read=6,
    tags=["Original Research", "US Cities", "Real Estate"],
    title="Which National Brokerage Names AI Engines Put Beside Real Estate Agents",
    h1="Which <em>National Brokerage</em> Names AI Engines Put Beside Real Estate Agents",
    h1_plain="Which National Brokerage Names AI Engines Put Beside Real Estate Agents",
    subtitle="We read 97 AI answers to a home buyer question in 20 US cities. 77 of them named a national brokerage brand next to the agents. One engine almost never did.",
    meta_desc="In 97 AI answers about real estate agents in 20 US cities, 77 named a national brokerage brand. Compass came up in 38 and Keller Williams in 37. Perplexity named one in 4 of 20 answers, Gemini in 20 of 20.",
    og_desc="77 of 97 AI answers about real estate agents named a national brokerage brand. Compass appeared in 38, Keller Williams in 37. Gemini did it in 20 of 20 answers, Perplexity in 4 of 20.",
    ld_desc="Original BrandGEO research counting how often ChatGPT, Claude, Gemini, Perplexity and Google AI Mode named a national brokerage brand (Compass, Keller Williams, RE/MAX, eXp Realty, Coldwell Banker, Sotheby's International Realty, Redfin, Berkshire Hathaway HomeServices, Douglas Elliman, Century 21) in 97 answers to a real estate agent question across 20 US cities.",
    keywords="ai real estate agent recommendations, chatgpt best realtor national brokerage, compass keller williams ai answers, ai search real estate agents, brokerage brand ai visibility, real estate agent ai search",
    about=["AI Visibility Research", "Real Estate", "Local Search", "Engine Behavior"],
    findings=[("77 of 97", "real estate answers named at least one national brokerage brand next to the agents"),
              ("38 and 37", "answers named Compass and Keller Williams, the two most common brands"),
              ("20 of 20", "Gemini answers named one, against 4 of 20 for Perplexity"),
              ("28 of 97", "answers named three or more different brokerage brands")],
    faq=[("Do AI engines recommend real estate agents or brokerages?",
          "Mostly agents, with a brokerage brand attached. In the 22 passages we read by hand, the brand was the company the named agent works under. Of 97 answers across 20 US cities, 77 named at least one national brokerage brand."),
         ("Which brokerage brand do AI engines name most for real estate agents?",
          "Compass appeared in 38 of 97 answers and Keller Williams in 37. RE/MAX appeared in 19, eXp Realty in 17, Coldwell Banker and Sotheby's International Realty in 16 each, Redfin in 15, Berkshire Hathaway HomeServices in 12, Douglas Elliman in 7 and Century 21 in 2."),
         ("Do all AI engines name national brokerages equally?",
          "No. Gemini named one in all 20 of its answers, Claude in 19 of 20, ChatGPT in 18 of 19, Google AI Mode in 16 of 18 and Perplexity in 4 of 20. With about 20 answers per engine, treat gaps of a few answers as small, but the Perplexity gap is large."),
         ("Does this study show why an engine names a brokerage?",
          "No. It counts what the engines wrote. It does not show why an agent or brand was picked, whether the brand is a ranking factor, or whether the agent is any good.")],
    related=[("/bg-113.html", "BG-113", "How Often AI Engines Put a National Brand Next to Local Property Managers",
              "The same check for property managers instead of agents."),
             ("/bg-107.html", "BG-107", "When an AI Engine Names No One: 15 Answers With No Firm in Them",
              "The answers where an engine named no firm at all."),
             ("/bg-106.html", "BG-106", "The Directories AI Engines Name When They Recommend Local Professionals",
              "The listing and review sites engines name for the same questions.")],
    cta_h="See which brokerage names AI engines put beside yours",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-114.png",
        kicker="BG-114 · Original Research",
        lines=[[("National Brokerages", "w")], [("Beside the Agents", "g")]],
        sub=["97 real estate answers,",
             "20 US cities, 5 engines."],
        stats=[("77 of 97", "answers named a national brokerage", "BrandGEO, July 2026"),
               ("38", "named Compass", "37 named Keller Williams"),
               ("20 of 20", "Gemini answers named one", "Perplexity: 4 of 20"),
               ("28 of 97", "named three or more brands", "different brokerages"),],
        footer="Agent or Brokerage Name",
    ),
    body="""  <p>Ask an AI engine for the best real estate agents for a home buyer in your city and you get a list of people. Next to most of those people sits the name of the company they work under. We wanted to count how often that company is a national brokerage brand, and which brands. A local agent reading the list learns whether the engines frame the competition as individual agents or as agents carrying a large brand.</p>

  <p><strong>77 of 97 answers (79%) named at least one national brokerage brand.</strong> 20 named none from our list. Two names dominate: Compass appeared in 38 answers and Keller Williams in 37. In 28 answers, three or more different brands appeared together.</p>

  <div class="callout">
    <div class="callout-label">How this was measured, and what it cannot tell you</div>
    <p>We asked one real estate agent question for home buyers in each of 20 US cities. ChatGPT, Claude, Gemini, Perplexity and Google AI Mode answered it on July 24 and 25, 2026, and 97 usable answers came back. We searched the answer text, with links removed, for ten national brand names: Compass, Keller Williams, RE/MAX, eXp Realty, Coldwell Banker, Sotheby's International Realty, Redfin, Berkshire Hathaway HomeServices, Douglas Elliman and Century 21. We also searched for Howard Hanna and Weichert and found neither.</p>
    <p>We read 22 matched passages by hand, spread over all five engines. All 22 were real: the brand was the company the named agent works under, or, for Redfin, a brokerage the engine recommended directly. Our list is short, so other national or regional brands exist and are not counted, which means the real share is higher. Stored Claude answers are cut at about 3,800 characters and Google AI Mode answers at 10,000, so brands late in a long answer are missed. We count what the engines wrote. We did not check whether any agent or brand is good, and we cannot say why an engine named it. No agent is named in this article.</p>
  </div>

  <h2>Which brands came up</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Brand</th><th>Answers (of 97)</th></tr></thead>
    <tbody>
      <tr><td>Compass</td><td>38</td></tr>
      <tr><td>Keller Williams</td><td>37</td></tr>
      <tr><td>RE/MAX</td><td>19</td></tr>
      <tr><td>eXp Realty</td><td>17</td></tr>
      <tr><td>Coldwell Banker</td><td>16</td></tr>
      <tr><td>Sotheby's International Realty</td><td>16</td></tr>
      <tr><td>Redfin</td><td>15</td></tr>
      <tr><td>Berkshire Hathaway HomeServices</td><td>12</td></tr>
      <tr><td>Douglas Elliman</td><td>7</td></tr>
      <tr><td>Century 21</td><td>2</td></tr>
      <tr><td><strong>At least one of these</strong></td><td>77</td></tr>
    </tbody>
  </table>
  </div>

  <p>Few answers stopped at one brand. 25 named exactly one, 24 named two, 18 named three, and 10 named four to six. A buyer comparing the list is looking at agents from several competing national networks side by side, each shown with its badge.</p>

  <h2>By engine</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Engine</th><th>Answers</th><th>Named a national brokerage</th><th>Compass</th><th>Keller Williams</th><th>Redfin</th></tr></thead>
    <tbody>
      <tr><td>Gemini</td><td>20</td><td>20</td><td>9</td><td>11</td><td>4</td></tr>
      <tr><td>Claude</td><td>20</td><td>19</td><td>9</td><td>8</td><td>0</td></tr>
      <tr><td>ChatGPT</td><td>19</td><td>18</td><td>7</td><td>8</td><td>10</td></tr>
      <tr><td>Google AI Mode</td><td>18</td><td>16</td><td>11</td><td>10</td><td>1</td></tr>
      <tr><td>Perplexity</td><td>20</td><td>4</td><td>2</td><td>0</td><td>0</td></tr>
    </tbody>
  </table>
  </div>

  <p>Four engines name a brokerage in nearly every answer, from 16 of 18 to 20 of 20. Perplexity is the outlier at 4 of 20, and the gap is too large to blame on a small sample. BG-107 covers answers where an engine named no firm at all, and that is part of the reason Perplexity's count is low here. We did not recount it for this article.</p>

  <p>The engines also differ in who they put beside the agents. ChatGPT named Redfin in 10 of 19 answers, as a brokerage to consider directly. Claude named it in none. Gemini and Google AI Mode leaned on the franchise networks, with Keller Williams in 11 of 20 and 10 of 18 answers. Gemini also gave the longest brand lists: 11 of its 20 answers named three or more different brokerages.</p>

  <h2>By city</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Answers in the city naming a national brokerage (each city has 4 or 5)</th><th>Cities</th></tr></thead>
    <tbody>
      <tr><td>5</td><td>2</td></tr>
      <tr><td>4</td><td>13</td></tr>
      <tr><td>3</td><td>5</td></tr>
    </tbody>
  </table>
  </div>

  <p>Unlike property management, where 3 cities had no national brand at all, no city here escaped. In every one of the 20 cities, at least 3 of the answers carried a national brokerage name. For a local agent, the question is not whether a national brand will appear in the answer, but which ones.</p>

  <h2>What else shares the answer</h2>

  <p>36 of the 97 answers also named a property portal such as Zillow or Realtor.com. That overlaps with BG-106, which counted the directories and review sites engines name, so we only note it here. A buyer reading these answers often meets an agent, a brokerage badge and a portal in the same list.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>If you are an independent agent or a small brokerage, expect to be listed beside agents who carry a national badge in about four answers out of five. Run your own city on the five engines and write down which brands sit next to you, and whether your own firm name appears in the same answer.</p>
    <p>Then check what an engine can read about you. Your firm name, years in the market, the neighborhoods you work and how many homes you sold are the facts these answers quote beside a name. This study cannot say that publishing them changes the list. It shows how often the national names are there.</p>
  </div>""",
))


ARTICLES_DAILY.append(dict(
    slug="bg-115", bid="BG-115", date="2026-11-08", date_label="November 8, 2026", read=6,
    tags=["Original Research", "US Cities", "Engine Behavior"],
    title="Which Year AI Engines Say Their Local Recommendations Are For",
    h1="Which <em>Year</em> AI Engines Say Their Local Recommendations Are For",
    h1_plain="Which Year AI Engines Say Their Local Recommendations Are For",
    subtitle="We read 585 AI answers about local firms, collected in July 2026. Half carried a year. When Claude put a year on its list, it was 2025 in 19 of 20 answers. Google AI Mode said 2026.",
    meta_desc="In 585 AI answers about local professionals collected in July 2026, 293 mentioned a year. Claude framed 20 answers by year and 19 of them said 2025. Google AI Mode framed 8, and 7 said 2026. None warned the answer could be out of date.",
    og_desc="293 of 585 AI answers about local firms carried a year. Claude labelled 20 of its lists by year, 19 of them 2025, in July 2026. Google AI Mode labelled 8, 7 of them 2026.",
    ld_desc="Original BrandGEO research counting how often ChatGPT, Claude, Gemini, Perplexity and Google AI Mode mention a year or say 'as of' in 585 answers about local professionals across 20 US cities, collected on July 24 and 25, 2026, and which year each engine puts on its list.",
    keywords="ai answers out of date, chatgpt local recommendations year, claude 2025 list, how current are ai recommendations, ai search freshness local business, google ai mode as of 2026",
    about=["AI Visibility Research", "Local Search", "Engine Behavior", "Freshness"],
    findings=[("293 of 585", "answers mentioned a year somewhere in the text"),
              ("19 of 20", "Claude answers that labelled their list by year named 2025, alone or as 2025 to 2026, in July 2026"),
              ("7 of 8", "Google AI Mode answers that labelled their list by year said 2026"),
              ("0", "answers warned that the information itself might be out of date")],
    faq=[("How often do AI engines say which year their recommendations are for?",
          "Rarely in so many words. Of 585 answers about local professionals in 20 US cities, 29 opened by placing the list in a year, such as 'for 2025' or 'as of 2026'. 293 mentioned a year somewhere, mostly as the edition of an award or a ranking."),
         ("Do AI engines give out of date local recommendations?",
          "Some label them with last year. The answers were collected on July 24 and 25, 2026. When Claude put a year on its list, it said 2025 or '2025 to 2026' in 19 of 20 answers. Google AI Mode said 2026 in 7 of 8. This study does not check whether the firms named were current."),
         ("Do AI answers warn that the information may be outdated?",
          "Not in this sample. None of the 585 answers said its own information might be out of date. 'As of' appeared in 11 answers."),
         ("Does this study show why an engine picks a year?",
          "No. It counts what the engines wrote. It does not show why an engine labelled a list with a given year, or whether the year affects which firms it names.")],
    related=[("/bg-112.html", "BG-112", "The Facts AI Engines Attach to the Local Firms They Recommend",
              "Award years and years in business, counted as credentials."),
             ("/bg-111.html", "BG-111", "How Often AI Engines Tell Buyers to Check a Firm Before Hiring It",
              "The other caveats engines give, and how often."),
             ("/bg-107.html", "BG-107", "When an AI Engine Names No One: 15 Answers With No Firm in Them",
              "The answers that named no firm at all.")],
    cta_h="See which year AI engines put on your market",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-115.png",
        kicker="BG-115 · Original Research",
        lines=[[("Which Year Is", "w")], [("This List For?", "g")]],
        sub=["585 answers, July 2026,",
             "20 US cities, 5 engines."],
        stats=[("293 of 585", "answers mentioned a year", "BrandGEO, July 2026"),
               ("19 of 20", "Claude year labels named 2025", "alone or as 2025 to 2026"),
               ("7 of 8", "Google AI Mode labels said 2026", "as of, for, based on"),
               ("0", "warned it may be out of date", "of 585 answers"),],
        footer="Year Labels in AI Answers",
    ),
    body="""  <p>When a buyer asks an AI engine for the best personal injury lawyer or property manager in their city, the answer often comes with a date attached: "top firms for 2025", "as of July 2026", "the 2026 Best Law Firms list". A date tells the reader how current the list claims to be. We wanted to count how often engines attach one, and which year they pick.</p>

  <p><strong>293 of 585 answers (50%) mentioned a year somewhere.</strong> Most of those years belong to an award or a ranking edition. Far fewer answers put the list itself in a year, and here the engines split. The answers were collected on July 24 and 25, 2026. When Claude labelled its list with a year, it said 2025, alone or as "2025 to 2026", in 19 of 20 answers. When Google AI Mode did, it said 2026 in 7 of 8.</p>

  <div class="callout">
    <div class="callout-label">How this was measured, and what it cannot tell you</div>
    <p>We asked six questions in each of 20 US cities: personal injury lawyers, real estate agents, property managers, immigration lawyers and two questions specific to the city. ChatGPT, Claude, Gemini, Perplexity and Google AI Mode answered on July 24 and 25, 2026, and 585 usable answers came back. We searched the answer text, with links removed so years inside web addresses do not count, for the years 2010 to 2026 and for "as of".</p>
    <p>For the year an answer puts on itself, we looked at the first 400 characters, where the heading or lead sentence sits, and read every match by hand. A year that belongs to an award edition or a source's ranking was not counted as a label. Stored Claude answers are cut at about 3,800 characters and ChatGPT and Google AI Mode answers at 10,000, so the counts of years anywhere in the text are lower bounds for those engines. The opening counts are not affected. We count what the engines wrote. We did not check whether the firms named were still current, and we cannot say why an engine chose a year.</p>
  </div>

  <h2>A year anywhere in the answer</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Engine</th><th>Answers</th><th>Any year</th><th>2026</th><th>2025</th><th>2024 or earlier</th></tr></thead>
    <tbody>
      <tr><td>Google AI Mode</td><td>111</td><td>85</td><td>60</td><td>29</td><td>46</td></tr>
      <tr><td>Claude</td><td>120</td><td>84</td><td>33</td><td>61</td><td>45</td></tr>
      <tr><td>ChatGPT</td><td>114</td><td>65</td><td>57</td><td>14</td><td>12</td></tr>
      <tr><td>Gemini</td><td>120</td><td>30</td><td>11</td><td>10</td><td>23</td></tr>
      <tr><td>Perplexity</td><td>120</td><td>29</td><td>16</td><td>12</td><td>9</td></tr>
    </tbody>
  </table>
  </div>

  <p>An answer can carry more than one year, so the year columns do not add up to the total. Three engines carry a year in more than half their answers, and two in about a quarter. The year most often written also differs. ChatGPT and Google AI Mode lean on 2026, mostly as the edition of a list: "Best Law Firms 2026", "Chambers USA 2026". Claude names 2025 in 61 answers, nearly twice as often as 2026.</p>

  <p>Two uses of a year account for most of these. A year next to an award, a ranking or a list showed up in 166 answers, and a founding year ("since 2005", "established in") in 162. BG-112 covered both as credentials, so we only count them here.</p>

  <h2>The year an answer puts on itself</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Engine</th><th>Answers that label the list with a year</th><th>Said 2026</th><th>Said 2025 to 2026</th><th>Said 2025</th></tr></thead>
    <tbody>
      <tr><td>Claude</td><td>20 of 120</td><td>1</td><td>10</td><td>9</td></tr>
      <tr><td>Google AI Mode</td><td>8 of 111</td><td>7</td><td>1</td><td>0</td></tr>
      <tr><td>Gemini</td><td>1 of 120</td><td>1</td><td>0</td><td>0</td></tr>
      <tr><td>ChatGPT</td><td>0 of 114</td><td>0</td><td>0</td><td>0</td></tr>
      <tr><td>Perplexity</td><td>0 of 120</td><td>0</td><td>0</td><td>0</td></tr>
    </tbody>
  </table>
  </div>

  <p>Claude's labels look like headings: a list of property managers "for 2025", real estate agents "in 2025 to 2026", a section titled with the year in brackets. It used them most on real estate agents (8 answers) and property management (7), then personal injury (3), immigration (1) and one city question about home builders. Only one of the 20 said 2026 alone. In July 2026, a reader of 9 of those answers was handed a list labelled with the year before.</p>

  <p>Google AI Mode's labels read as a timestamp instead: "as of July 2026", "based on 2026 data", "for 2026". ChatGPT and Perplexity never labelled the list itself. They put years on the evidence instead, the edition of the ranking or the year of the award they cite. That is a different signal to a reader: it says where a claim came from, not when the list was made.</p>

  <h2>Hedges about freshness</h2>

  <p>"As of" appeared in 11 answers: Google AI Mode 5, ChatGPT 3, Claude 3, and none from Gemini or Perplexity. None of the 585 answers warned that its own information might be out of date. One Perplexity answer declined to name agents at all because it might give outdated picks, which is one of the answers BG-107 counted. BG-111 counted the other caveats engines add, such as checking reviews and asking for a consultation; a caveat about the age of the list itself did not show up.</p>

  <p>So a buyer gets a list and, at most, a year on it, and the year depends on which engine they asked. In the same two days of July, one engine labelled its lists 2025 and another labelled its lists 2026.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>Ask the five engines about your own trade in your own city and note the year each one puts on its answer, and the year of every award or ranking it quotes beside your name and your competitors'. If an engine credits a competitor with this year's list and you with an edition from three years ago, that is what a buyer reads.</p>
    <p>Then make the current facts easy to find: the edition year of each award on your site, a dated "last updated" line on your service and pricing pages, and current figures in your business profiles. This study cannot say that dated pages change which year an engine picks. It shows how often the year is there, and how much it varies.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-116", bid="BG-116", date="2026-11-09", date_label="November 9, 2026", modified="2026-12-27", read=6,
    tags=["Original Research", "London and Dublin", "Cross-Engine Consensus"],
    title="London and Dublin, Same Questions: Which Names AI Engines Carry Across the Border",
    h1="London and Dublin, Same Questions: Which Names AI Engines <em>Carry Across</em> the Border",
    h1_plain="London and Dublin, Same Questions: Which Names AI Engines Carry Across the Border",
    subtitle="We asked four AI engines the same eight business questions in London and Dublin. Software names travelled: 14 of 18 showed up in both cities. Law firms and advisors did not: 4 shared names across five questions.",
    meta_desc="Four AI engines answered the same eight business questions for London and Dublin in July 2026. 14 of 18 software names appeared in both cities. Banking split along the border, with Revolut the only name in all 8 answers. Law and advice questions shared 4 firms in total.",
    og_desc="Same questions, London and Dublin, four AI engines. 14 of 18 software names appeared in both cities. Law and advice shared 4 firms across five questions. Revolut was the only bank in all 8 answers.",
    ld_desc="Original BrandGEO research comparing what Claude, Gemini, Meta AI and Perplexity named when asked the same eight business questions for London and Dublin on July 10, 2026: which software, banking, law and wealth management names appear in both cities' answers and which stay on one side.",
    keywords="ai recommendations london dublin, chatgpt uk vs ireland, ai visibility across countries, do ai engines recommend the same brands in different cities, international ai visibility, perplexity gemini claude london dublin",
    about=["AI Visibility Research", "Cross-Engine Consensus", "International Markets", "Professional Services"],
    findings=[("14 of 18", "software names named twice in one city also appeared in the other city's answers"),
              ("8 of 8", "business banking answers in both cities that named Revolut, the only bank in all of them"),
              ("4", "firms named in both cities across five law and advice questions"),
              ("0", "of those 4 firms named by more than one engine in either city")],
    faq=[("Do AI engines recommend the same brands in London and Dublin?",
          "For software, mostly yes. When four engines were asked about CRM and project management tools for each city, 14 of the 18 names that came up at least twice appeared in both cities' answers. For law firms, financial advisors and property solicitors, almost never: across five questions only 4 firms appeared on both sides, each in one answer per city."),
         ("Which business banking apps did AI engines name for the UK and Ireland?",
          "Revolut appeared in all 4 answers for each country. Monzo and Starling appeared in all 4 UK answers and none of the Irish ones. AIB, N26 and Bank of Ireland each appeared in 3 Irish answers and no UK answer. Tide and Wise appeared on both sides."),
         ("If my firm is visible in AI answers in one country, will it show up in another?",
          "This study suggests it depends on what you sell. Software and app brands crossed from one city to the other. Professional firms almost never did, even when the question was worded the same. Check each market on its own."),
         ("How many answers is this based on?",
          "64 answers: 8 questions, 2 cities, 4 engines (Claude, Gemini, Meta AI and Perplexity), collected on July 10, 2026. That is a small sample, so we report counts, not percentages, and we do not claim why an engine named a firm.")],
    related=[("/bg-016.html", "BG-016", "Cross-Engine Consensus: Three or More AI Engines Shared a Name in 17 of 20 Categories",
              "Agreement between engines inside one city, from the same July collection."),
             ("/ai-visibility-for-london.html", "London", "AI Visibility in London",
              "The London answers, question by question."),
             ("/ai-visibility-for-dublin.html", "Dublin", "AI Visibility in Dublin",
              "The Dublin answers, question by question.")],
    cta_h="See which names AI engines give in your own market",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-116.png",
        kicker="BG-116 · Original Research",
        lines=[[("London and Dublin,", "w")], [("Same Questions", "g")]],
        sub=["64 answers, July 2026,",
             "4 engines, 8 questions."],
        stats=[("14 of 18", "software names in both cities", "CRM and project tools"),
               ("8 of 8", "banking answers named Revolut", "4 London, 4 Dublin"),
               ("4", "firms shared in law and advice", "across 5 questions"),
               ("0", "of them named twice in a city", "1 answer per side each"),],
        footer="London and Dublin in AI Answers",
    ),
    body="""  <div class="callout">
    <div class="callout-label">Correction, 27 December 2026</div>
    <p>This article first said that 14 of 17 software names appeared in both cities and that Bank of Ireland was in 2 Irish answers. The corrected figures are 14 of 18 and 3. Our first read missed the CRM Workbooks, named in two London answers, and one Irish answer that wrote Bank of Ireland as "BOI".</p>
  </div>

  <p>A company that sells in both the UK and Ireland usually asks one question about AI search: if the engines recommend us in London, do they recommend us in Dublin too? We had the data to check. On July 10, 2026 we asked four AI engines the same eight business questions for London and for Dublin, and compared the names in the two sets of answers.</p>

  <p><strong>The answer splits by what you sell.</strong> Software names crossed the border: 14 of the 18 CRM and project management tools named at least twice in one city also appeared in the other. Business banking split along the border, with Revolut the only name in all 8 answers. Law firms, financial advisors and property solicitors almost never crossed: across five questions, 4 firms appeared in both cities, and each of them in only one answer per city.</p>

  <div class="callout">
    <div class="callout-label">How this was measured, and what it cannot tell you</div>
    <p>Claude, Gemini, Meta AI and Perplexity each answered eight questions for London and the same eight for Dublin, 64 answers in all. Three questions were worded the same apart from the city (commercial contract disputes, wealth management for expats, property purchase solicitors), one apart from the country (business banking apps), and four were close but not identical: the London CRM question asked for UK-based software, the Dublin one for tools used by startups. ChatGPT answered in London but returned errors in Dublin that day, so it is left out of both sides. Meta AI has since been retired from our collection; its July answers stay in.</p>
    <p>For software and banking we searched the answer text for a list of brand names, with word boundaries, and read every hit in context. A product missing from that list is not counted. For the five law and advice questions we listed every firm named, by hand, and searched for each one in the other city's answers. With 4 answers per city per question, we report counts, not percentages. We count what the engines wrote. We cannot say why an engine named a firm, and we do not name law or wealth firms here, since most carry their founders' surnames.</p>
  </div>

  <h2>Software: the same names on both sides</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Question</th><th>Names in 2 or more answers in a city</th><th>Also in the other city</th><th>Named in both, answers out of 4 (London, Dublin)</th></tr></thead>
    <tbody>
      <tr><td>CRM software</td><td>8</td><td>6</td><td>Zoho 3 and 3, HubSpot 2 and 4, Pipedrive 2 and 4, Freshsales 2 and 2, Salesforce 1 and 4, monday.com 1 and 2</td></tr>
      <tr><td>Project management</td><td>10</td><td>8</td><td>Asana 4 and 3, ClickUp 4 and 3, Trello 4 and 3, monday.com 3 and 4, Jira 3 and 3, Basecamp 3 and 3, Notion 3 and 1, Wrike 2 and 1</td></tr>
    </tbody>
  </table>
  </div>

  <p>Four names stayed on one side. Capsule appeared in all 4 London CRM answers and no Dublin one, and the London question asked for UK-based software; two of the answers described Capsule as British or London-based. Workbooks appeared in 2 London CRM answers and no Dublin one; Meta AI described it as based in Reading, near London, and Claude called it UK-centric. Linear appeared in 2 London project management answers and Smartsheet in 2 Dublin ones. Everything else that came up more than once came up in both cities.</p>

  <h2>Banking: split along the border, with one exception</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Name</th><th>UK answers (of 4)</th><th>Ireland answers (of 4)</th></tr></thead>
    <tbody>
      <tr><td>Revolut</td><td>4</td><td>4</td></tr>
      <tr><td>Monzo</td><td>4</td><td>0</td></tr>
      <tr><td>Starling</td><td>4</td><td>0</td></tr>
      <tr><td>Tide</td><td>3</td><td>1</td></tr>
      <tr><td>Wise</td><td>2</td><td>3</td></tr>
      <tr><td>AIB</td><td>0</td><td>3</td></tr>
      <tr><td>N26</td><td>0</td><td>3</td></tr>
      <tr><td>Bank of Ireland</td><td>0</td><td>3</td></tr>
    </tbody>
  </table>
  </div>

  <p>The question was the same apart from the country. UK answers named UK challenger banks, and Irish answers named Irish banks and N26. Of the 8 names that came up at least twice, 3 appeared in both countries, and only Revolut was in every answer on both sides. Banking is a regulated product sold country by country, and the answers follow that line.</p>

  <h2>Law and advice: almost no overlap</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Question</th><th>Firms named in both cities</th><th>Answers naming them (London, Dublin)</th></tr></thead>
    <tbody>
      <tr><td>Employment law</td><td>1</td><td>1 and 1</td></tr>
      <tr><td>Commercial contract dispute</td><td>0</td><td>none</td></tr>
      <tr><td>Financial advisors</td><td>0</td><td>none</td></tr>
      <tr><td>Wealth management for expats</td><td>3</td><td>1 and 1 each</td></tr>
      <tr><td>Property purchase solicitors</td><td>0</td><td>none</td></tr>
    </tbody>
  </table>
  </div>

  <p>The commercial dispute question was worded the same for both cities, and the four engines agreed strongly inside each city: one London firm was in all 4 London answers, and five Dublin firms were in all 4 Dublin answers. Not one name crossed. The property question, also worded the same, gave two separate lists with nothing in common.</p>

  <p>The four shared names have something in common. The one employment firm is a large UK firm, and the Dublin answer named its Dublin office. The three wealth managers are UK firms, and each Dublin answer introduced them through an Irish office or presence. None was named by a second engine in either city. So the overlap that exists sits with firms that have a presence in both countries, and even there it is one engine on each side.</p>

  <p>Two answers named no firm of their own. Gemini, asked about London contract disputes, said it could not recommend a firm, then named four as examples of what a legal directory ranks. Perplexity, asked about London financial advisors, pointed to two adviser directories and a regulator's search tool instead of any firm.</p>

  <h2>What this means for a business in two countries</h2>

  <p>For a software or app company, the result is encouraging: if the engines name you in one of these cities, they probably name you in the other, because the answer is about the product, not the place. For a bank, the country decides the list. For a law firm or an advisor, visibility in one city carried almost nothing into the other in this sample, even for firms with offices in both.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>If you sell a product across borders, check one market first and spot check the second; the names in these answers mostly travelled. If you sell a service, or anything regulated, treat each country as its own audit. Ask each engine the question a buyer in that city would type, and note whether your local office is named under its local name.</p>
    <p>If you have an office in a second country, give it its own page, its own business profile and its own local facts, so an engine answering a Dublin question has a Dublin page to read. This study cannot show that doing so changes what an engine names. It shows how little crossed the border on its own.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-117", bid="BG-117", date="2026-11-10", date_label="November 10, 2026", read=6,
    tags=["Original Research", "US Cities", "Immigration Law"],
    title="How AI Engines Use AILA When They Recommend Immigration Lawyers",
    h1="How AI Engines Use <em>AILA</em> When They Recommend Immigration Lawyers",
    h1_plain="How AI Engines Use AILA When They Recommend Immigration Lawyers",
    subtitle="We read 97 AI answers about immigration lawyers in 20 US cities. ChatGPT named the American Immigration Lawyers Association in all 19 of its answers, mostly as a way to check a lawyer. Perplexity named it in none of 20.",
    meta_desc="In 97 AI answers about immigration lawyers across 20 US cities, collected in July 2026, 43 named AILA. ChatGPT did in 19 of 19 and told buyers to check or ask about membership in all 19. Claude used it as a lawyer's credential in 13 of 20. Perplexity never named it.",
    og_desc="43 of 97 AI answers about immigration lawyers named AILA. ChatGPT: 19 of 19, as a way to check a lawyer. Claude: 13 of 20, as a credential. Perplexity: 0 of 20.",
    ld_desc="Original BrandGEO research counting how often ChatGPT, Claude, Gemini, Perplexity and Google AI Mode name the American Immigration Lawyers Association (AILA) in 97 answers about immigration lawyers across 20 US cities, collected on July 24 and 25, 2026, and whether they use it as a firm's credential or as a way for the buyer to check a lawyer.",
    keywords="aila ai answers, immigration lawyer ai visibility, chatgpt immigration lawyer recommendation, aila membership credential, ai search immigration attorney, does chatgpt check aila",
    about=["AI Visibility Research", "Local Search", "Immigration Law", "Credentials"],
    findings=[("43 of 97", "immigration lawyer answers named AILA; 0 of 488 answers to the other questions did"),
              ("19 of 19", "ChatGPT answers named AILA, and all 19 told the buyer to use it to check or find a lawyer"),
              ("13 of 20", "Claude answers named AILA, every time as a membership attached to a named lawyer or firm"),
              ("0 of 20", "Perplexity answers named AILA")],
    faq=[("Do AI engines mention AILA when recommending immigration lawyers?",
          "Often, but it depends on the engine. In 97 answers about immigration lawyers across 20 US cities, collected in July 2026, 43 named the American Immigration Lawyers Association. ChatGPT named it in 19 of 19 answers, Claude in 13 of 20, Gemini in 8 of 20, Google AI Mode in 3 of 18 and Perplexity in none of 20."),
         ("How do AI engines use AILA membership?",
          "Two ways. 33 answers attached AILA to a named lawyer or firm as a credential: a membership, a chapter role, a conference. 22 answers told the buyer to use AILA to check or find a lawyer, through its lawyer search, a local chapter, or by asking the lawyer whether they are a member. ChatGPT did the second in all 19 of its answers; the other engines did it once each."),
         ("Should an immigration lawyer mention AILA membership on their website?",
          "This study cannot say that it changes which lawyers an engine names. It shows that when Claude, Gemini and Google AI Mode named AILA, they almost always attached it to a specific lawyer, and ChatGPT told buyers in 11 of 19 answers to ask a lawyer directly whether they are a member."),
         ("Did the engines check whether the lawyers really are AILA members?",
          "We did not check, and the answers do not say they did. Some ChatGPT answers cited the firm's own site or a directory for the claim. We count what the engines wrote.")],
    related=[("/bg-112.html", "BG-112", "The Facts AI Engines Attach to the Local Firms They Recommend",
              "Years in business, board certification and awards, counted across all trades."),
             ("/bg-111.html", "BG-111", "How Often AI Engines Tell Buyers to Check a Firm Before Hiring It",
              "The other checks engines tell buyers to make, and which engine makes them."),
             ("/bg-109.html", "BG-109", "How Often AI Engines Give a Street Address or Phone Number for the Firms They Name",
              "Which contact details come with the firms engines name.")],
    cta_h="See what AI engines say about your firm's credentials",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-117.png",
        kicker="BG-117 · Original Research",
        lines=[[("AILA in AI", "w")], [("Lawyer Answers", "g")]],
        sub=["97 immigration answers,",
             "July 2026, 20 US cities."],
        stats=[("43 of 97", "answers named AILA", "BrandGEO, July 2026"),
               ("19 of 19", "ChatGPT answers named it", "all as a way to check"),
               ("13 of 20", "Claude answers named it", "all as a credential"),
               ("0 of 20", "Perplexity answers named it", "immigration question"),],
        footer="AILA in AI Answers",
    ),
    body="""  <p>Ask an AI engine for the best immigration lawyer in your city and one name comes up that is not a law firm: the American Immigration Lawyers Association, AILA, the national association of immigration attorneys. We counted how often each engine names it and, reading every answer by hand, what it uses the name for.</p>

  <p><strong>43 of 97 immigration answers named AILA.</strong> None of the 488 answers to our other questions did, so this is a signal specific to the trade. The engines split into two habits. ChatGPT named AILA in all 19 of its answers and, in every one, told the buyer to use it to check or find a lawyer. Claude named it in 13 of 20, and every time as a membership attached to a lawyer it was recommending. Perplexity never named it.</p>

  <div class="callout">
    <div class="callout-label">How this was measured, and what it cannot tell you</div>
    <p>We asked the same immigration lawyer question in each of 20 US cities. ChatGPT, Claude, Gemini, Perplexity and Google AI Mode answered on July 24 and 25, 2026, and 97 usable answers came back (ChatGPT 19, after one city's July rows were removed in a later refresh). We searched the answer text for "AILA" as a whole word and for the full name, then read all 43 matching answers and sorted each mention into one of two uses: a credential attached to a named lawyer or firm, or advice to the buyer to use AILA to check or find a lawyer. An answer can do both.</p>
    <p>Stored Claude answers are cut at about 3,800 characters and ChatGPT and Google AI Mode answers at 10,000, so the counts are lower bounds for those engines. We count what the engines wrote. We did not check whether the lawyers named are AILA members, and we cannot say why an engine named the association or whether doing so affects which lawyers it picks.</p>
  </div>

  <h2>Who names AILA</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Engine</th><th>Answers</th><th>Named AILA</th><th>As a lawyer's credential</th><th>As a way to check or find a lawyer</th></tr></thead>
    <tbody>
      <tr><td>ChatGPT</td><td>19</td><td>19</td><td>11</td><td>19</td></tr>
      <tr><td>Claude</td><td>20</td><td>13</td><td>13</td><td>1</td></tr>
      <tr><td>Gemini</td><td>20</td><td>8</td><td>7</td><td>1</td></tr>
      <tr><td>Google AI Mode</td><td>18</td><td>3</td><td>2</td><td>1</td></tr>
      <tr><td>Perplexity</td><td>20</td><td>0</td><td>0</td><td>0</td></tr>
      <tr><td>All five</td><td>97</td><td>43</td><td>33</td><td>22</td></tr>
    </tbody>
  </table>
  </div>

  <p>12 answers used AILA both ways, 11 of them from ChatGPT. So 21 answers used it only as a credential and 10 only as a check.</p>

  <h2>AILA as a credential</h2>

  <p>In 33 answers the association appears inside a lawyer's or firm's description: a member, a past chapter chair, a speaker at its conferences, a firm whose attorneys all belong. This is the use Claude, Gemini and Google AI Mode share. Claude did it in all 13 of its AILA answers, often several times in one answer, one line per recommended lawyer, next to bar admissions and languages spoken. Gemini did it in 7 of its 8. Google AI Mode did it twice, once under a heading it labelled "Credentials".</p>

  <p>AILA is one of several credentials in these answers. Board certification or a certified specialist title, which BG-112 counted across trades, appeared in 29 of the 97 immigration answers: Claude 9, ChatGPT 7, Google AI Mode 7, Gemini 6, Perplexity 0. ChatGPT often put the two side by side, telling buyers to prefer a lawyer who is an AILA member or board certified in immigration law.</p>

  <h2>AILA as a way to check a lawyer</h2>

  <p>In 22 answers AILA was addressed to the buyer, not attached to a firm. Here ChatGPT is almost alone: 19 of the 22. Its advice took three forms, often more than one per answer:</p>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>What ChatGPT told the buyer</th><th>ChatGPT answers (of 19)</th></tr></thead>
    <tbody>
      <tr><td>Ask the lawyer: "Are you an AILA member?"</td><td>11</td></tr>
      <tr><td>Use AILA's lawyer search, directory or a local chapter</td><td>9</td></tr>
      <tr><td>Said membership is a useful filter but not a guarantee</td><td>3</td></tr>
    </tbody>
  </table>
  </div>

  <p>The other engines did this once each. One Gemini answer called the AILA lawyer finder the most important resource and suggested finding smaller firms through it. One Claude answer, after its list, told the buyer to look for AILA members. One Google AI Mode answer carried it in its source list, through a university page that sends students to the association's site.</p>

  <p>This sits next to what BG-111 found across all trades: ChatGPT is the engine most likely to tell a buyer to verify a firm before hiring it. In immigration answers, AILA is the specific check it names.</p>

  <h2>Why Perplexity's zero needs context</h2>

  <p>Perplexity's 20 immigration answers averaged about 1,100 characters, against 3,000 to 3,900 for ChatGPT, Claude and Gemini. Two of them said Perplexity had no search results to work from. None mentioned board certification either, and one mentioned a bar association. Perplexity's short answers carried almost no credentials of any kind, so its zero for AILA is part of that pattern, not a sign it treats the association differently from other credentials.</p>

  <p>For context, the government bodies also came up: USCIS, the federal agency that decides most applications, in 22 answers (ChatGPT 12, Google AI Mode 5, Claude 3, Gemini 1, Perplexity 1), and EOIR, which runs the immigration courts, in 3, all from ChatGPT. The professional association was named about twice as often as the agency.</p>

  <h2>What this means for an immigration firm</h2>

  <p>Two different buyers see two different things. A buyer who asks Claude, Gemini or Google AI Mode sees AILA as a line in some lawyers' descriptions and not in others. A buyer who asks ChatGPT is told, in most answers, to ask every lawyer about AILA membership or to look them up through the association. Either way, membership is the one credential in this trade that four of the five engines brought up unprompted.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>Ask the five engines who the best immigration lawyers in your city are, and note whether your membership, chapter role or board certification appears next to your name, and next to your competitors'. If ChatGPT tells a buyer to check AILA, make sure your listing there is current and matches your website.</p>
    <p>On your own site, state each attorney's AILA membership and any chapter role in plain text on their profile page, with the year, alongside bar admissions and certifications. This study cannot show that doing so changes which lawyers an engine names. It shows how often the engines bring the association up, and how differently they use it.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-118", bid="BG-118", date="2026-11-11", date_label="November 11, 2026", read=6,
    tags=["Original Research", "US Cities", "Personal Injury"],
    title="Which Case Types AI Engines Attach to Personal Injury Firms",
    h1="Which Case Types AI Engines Attach to <em>Personal Injury</em> Firms",
    h1_plain="Which Case Types AI Engines Attach to Personal Injury Firms",
    subtitle="We read 97 AI answers about personal injury lawyers in 20 US cities. Four engines tied case types like wrongful death and truck crashes to the firms they named. Perplexity listed the same case types, but as a filter for the buyer, almost never next to a firm.",
    meta_desc="In 97 AI answers about personal injury lawyers across 20 US cities, collected in July 2026, 81 mentioned wrongful death. ChatGPT, Claude, Gemini and Google AI Mode attached it to a named firm in 59 of 62 such answers. Perplexity mentioned it in 19 of 20 and attached it to a firm once.",
    og_desc="81 of 97 AI answers about personal injury lawyers mentioned wrongful death. Four engines tied it to a named firm in 59 of 62. Perplexity: 19 mentions, 1 tied to a firm.",
    ld_desc="Original BrandGEO research counting which personal injury case types (car, truck, wrongful death, medical malpractice and nine others) ChatGPT, Claude, Gemini, Perplexity and Google AI Mode mention in 97 answers about personal injury lawyers across 20 US cities, collected on July 24 and 25, 2026, and, read by hand, whether each mention is attached to a named firm or offered to the buyer as a filter.",
    keywords="personal injury lawyer ai visibility, chatgpt personal injury lawyer recommendation, ai search wrongful death lawyer, perplexity law firm recommendations, truck accident lawyer ai answers, practice areas ai engines",
    about=["AI Visibility Research", "Local Search", "Personal Injury Law", "Practice Areas"],
    findings=[("6.2", "case types named per personal injury answer on average, from 4.0 (Perplexity) to 8.3 (ChatGPT)"),
              ("59 of 62", "wrongful death mentions by ChatGPT, Claude, Gemini and Google AI Mode attached to a named firm"),
              ("1 of 19", "Perplexity answers mentioning wrongful death that attached it to a firm"),
              ("0 of 20", "Perplexity answers naming motorcycle, dog bite, pedestrian, nursing home or rideshare cases")],
    faq=[("Do AI engines say which cases a personal injury firm handles?",
          "Most do. In 97 answers about personal injury lawyers across 20 US cities, collected in July 2026, the engines named 6.2 case types per answer on average. When ChatGPT, Claude, Gemini and Google AI Mode mentioned a case type, they mostly attached it to a named firm: in 59 of 62 answers for wrongful death, 49 of 55 for medical malpractice and 45 of 50 for truck crashes. Perplexity did so in 1 of 19, 2 of 9 and 2 of 10."),
         ("Which personal injury case types do AI engines mention most?",
          "Car accidents (86 of 97 answers), wrongful death (81), premises liability or slip and fall (69), medical malpractice (64) and truck crashes (60). Rideshare (10), nursing home (14) and dog bite (18) came last."),
         ("Why does Perplexity rarely attach case types to firms?",
          "We cannot say why. We can say what it wrote: its personal injury answers were short (median about 1,450 characters, against 3,000 to 4,300 for ChatGPT, Claude and Gemini) and used case types as a list for the buyer to compare firms on or to narrow a later search, not as a description of a firm."),
         ("Should a personal injury firm list its case types on its website?",
          "This study cannot show that doing so changes which firms an engine names. It shows that four of the five engines described the firms they named by case type, so a buyer reading those answers sees a firm's case types next to its name.")],
    related=[("/bg-112.html", "BG-112", "The Facts AI Engines Attach to the Local Firms They Recommend",
              "Years in business, board certification and awards, counted across all trades."),
             ("/bg-110.html", "BG-110", "What Fees AI Engines Quote When They Recommend Lawyers, Agents and Property Managers",
              "Contingency percentages and other fees, counted on the same answers."),
             ("/bg-107.html", "BG-107", "When an AI Engine Names No One: 15 Answers With No Firm in Them",
              "The answers that named no firm at all, by engine.")],
    cta_h="See which case types AI engines attach to your firm",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-118.png",
        kicker="BG-118 · Original Research",
        lines=[[("Case Types in", "w")], [("Injury Answers", "g")]],
        sub=["97 personal injury answers,",
             "July 2026, 20 US cities."],
        stats=[("6.2", "case types per answer", "BrandGEO, July 2026"),
               ("59 of 62", "wrongful death mentions", "tied to a firm, 4 engines"),
               ("1 of 19", "Perplexity mentions", "tied to a firm"),
               ("81 of 97", "answers named", "wrongful death"),],
        footer="Case Types in AI Answers",
    ),
    body="""  <p>Ask an AI engine for the best personal injury lawyer in your city and most answers do more than list names. They say what each firm handles: car crashes, truck wrecks, wrongful death, medical malpractice. We counted which case types each engine names, and, reading the answers by hand, whether a case type was attached to a firm or offered to the buyer as a way to choose.</p>

  <p><strong>The engines named 6.2 case types per answer on average, and 93 of 97 answers named at least three.</strong> The split is in how they used them. ChatGPT, Claude, Gemini and Google AI Mode described the firms they named by case type. Perplexity named nearly as many case types in its lists, but as filters for the buyer: compare firms by case type, or ask it to narrow the list to car accidents or wrongful death.</p>

  <div class="callout">
    <div class="callout-label">How this was measured, and what it cannot tell you</div>
    <p>We asked the same personal injury lawyer question in each of 20 US cities. ChatGPT, Claude, Gemini, Perplexity and Google AI Mode answered on July 24 and 25, 2026, and 97 usable answers came back (ChatGPT 19, after one city's July rows were removed in a later refresh; Google AI Mode 18). We searched the answer text for 13 case types, each with a word pattern, and counted the answers that named each one. For wrongful death, medical malpractice and truck crashes we then read every matching passage and sorted each answer: a case type attached to a named firm or lawyer, or only a general mention addressed to the buyer.</p>
    <p>Stored Claude answers are cut at about 3,800 characters and ChatGPT and Google AI Mode answers at 10,000, so the counts are lower bounds for those engines. We count what the engines wrote. We did not check whether the firms really handle the cases attached to them, and we cannot say why an engine described a firm the way it did.</p>
  </div>

  <h2>Which case types come up</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Case type</th><th>ChatGPT (19)</th><th>Claude (20)</th><th>Gemini (20)</th><th>Google AI Mode (18)</th><th>Perplexity (20)</th><th>All (97)</th></tr></thead>
    <tbody>
      <tr><td>Car accident</td><td>17</td><td>18</td><td>14</td><td>18</td><td>19</td><td>86</td></tr>
      <tr><td>Wrongful death</td><td>19</td><td>15</td><td>12</td><td>16</td><td>19</td><td>81</td></tr>
      <tr><td>Premises liability, slip and fall</td><td>18</td><td>13</td><td>9</td><td>16</td><td>13</td><td>69</td></tr>
      <tr><td>Medical malpractice</td><td>15</td><td>16</td><td>10</td><td>14</td><td>9</td><td>64</td></tr>
      <tr><td>Truck crash</td><td>17</td><td>13</td><td>7</td><td>13</td><td>10</td><td>60</td></tr>
      <tr><td>Brain, spinal or catastrophic injury</td><td>17</td><td>7</td><td>10</td><td>15</td><td>8</td><td>57</td></tr>
      <tr><td>Workplace or construction injury</td><td>10</td><td>12</td><td>8</td><td>12</td><td>1</td><td>43</td></tr>
      <tr><td>Product liability</td><td>10</td><td>10</td><td>8</td><td>11</td><td>1</td><td>40</td></tr>
      <tr><td>Motorcycle</td><td>10</td><td>6</td><td>9</td><td>9</td><td>0</td><td>34</td></tr>
      <tr><td>Pedestrian or bicycle</td><td>11</td><td>4</td><td>3</td><td>10</td><td>0</td><td>28</td></tr>
      <tr><td>Dog bite</td><td>6</td><td>5</td><td>3</td><td>4</td><td>0</td><td>18</td></tr>
      <tr><td>Nursing home</td><td>5</td><td>3</td><td>1</td><td>5</td><td>0</td><td>14</td></tr>
      <tr><td>Rideshare (Uber, Lyft)</td><td>3</td><td>2</td><td>0</td><td>5</td><td>0</td><td>10</td></tr>
      <tr><td>Average types per answer</td><td>8.3</td><td>6.2</td><td>4.7</td><td>8.2</td><td>4.0</td><td>6.2</td></tr>
    </tbody>
  </table>
  </div>

  <p>Car accidents and wrongful death were near universal. Below the top five the engines part. ChatGPT and Google AI Mode reached deep into the list: pedestrian and bicycle cases in 11 of 19 and 10 of 18 answers. Perplexity named none of motorcycle, pedestrian, dog bite, nursing home or rideshare cases in 20 answers, and workplace and product cases once each. One Gemini answer and one Perplexity answer named no case type at all.</p>

  <h2>Attached to a firm, or handed to the buyer</h2>

  <p>A case type in an answer can do two jobs. It can describe a firm ("handles car accidents, truck wrecks and wrongful death"), or it can be advice to the buyer ("the best choice depends on whether your case is a car crash or medical malpractice"). We read every passage for three case types and counted the answers where at least one mention was attached to a named firm or lawyer.</p>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Engine</th><th>Wrongful death</th><th>Medical malpractice</th><th>Truck crash</th></tr></thead>
    <tbody>
      <tr><td>ChatGPT</td><td>16 of 19</td><td>11 of 15</td><td>14 of 17</td></tr>
      <tr><td>Claude</td><td>15 of 15</td><td>15 of 16</td><td>12 of 13</td></tr>
      <tr><td>Gemini</td><td>12 of 12</td><td>10 of 10</td><td>6 of 7</td></tr>
      <tr><td>Google AI Mode</td><td>16 of 16</td><td>13 of 14</td><td>13 of 13</td></tr>
      <tr><td>Perplexity</td><td>1 of 19</td><td>2 of 9</td><td>2 of 10</td></tr>
      <tr><td>All five</td><td>60 of 81</td><td>51 of 64</td><td>47 of 60</td></tr>
    </tbody>
  </table>
  </div>

  <p>Read the table by row. Claude, Gemini and Google AI Mode almost never mentioned these case types except to describe a firm. ChatGPT did both: it described each firm by its best fit, and many of its answers also opened by telling the buyer that the right firm depends on the case type. Perplexity is the other way round. Of its 19 answers that mentioned wrongful death, 18 did so only in a list for the buyer, typically "compare firms on case type: car accident, truck crash, wrongful death" or an offer to narrow the list to the best firms for one of them. Across the three case types, 4 of its 20 answers tied any of them to a firm, each time in a single short line.</p>

  <h2>Why Perplexity's lists look different</h2>

  <p>Perplexity's personal injury answers were short: a median of about 1,450 characters, against 3,000 to 4,300 for Claude, Gemini and ChatGPT, and close to the 10,000 character cap for Google AI Mode. A short answer has room for a few firm names and little description of each. Its case types sat in the closing advice instead. That fits what BG-112 found across all trades: Perplexity attached almost no facts of any kind, years in business, certifications or awards, to the firms it named.</p>

  <p>So the same question gets two kinds of answer. On four engines a buyer with a truck crash can see, next to a firm's name, that it handles truck crashes. On Perplexity the buyer is told that case type matters and is left to find out which firm handles what.</p>

  <h2>What this means for a personal injury firm</h2>

  <p>When an engine described a firm, it described it in the language of case types, and it used the same handful most of the time: car accidents, wrongful death, premises liability, medical malpractice, truck crashes. The narrower types, dog bites, nursing home neglect, rideshare crashes, appeared in a minority of answers. A firm that focuses on one of those cannot assume an engine will mention it.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>Ask the five engines who the best personal injury lawyers in your city are, and write down the case types each one attaches to your firm and to the firms named next to you. If an engine lists your firm with case types you do not handle, or leaves out the one you are known for, that is the gap to look at.</p>
    <p>On your own site, give each case type you take its own page in plain words, with the results you can state publicly, and use the same names buyers use: truck accident, wrongful death, medical malpractice. This study cannot show that doing so changes which firms an engine names or what it says about them. It shows that four of five engines describe firms by case type, and which case types they reach for.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-119", bid="BG-119", date="2026-11-12", date_label="November 12, 2026", modified="2026-12-27", read=6,
    tags=["Original Research", "US Cities", "Austin"],
    title="AI Visibility in Austin: 18 Firms on All Three Engines' Lists, 12 of Them Home Builders",
    h1="AI Visibility in Austin: 18 Firms on All Three Lists, <em>12 of Them Home Builders</em>",
    h1_plain="AI Visibility in Austin: 18 Firms on All Three Lists, 12 of Them Home Builders",
    subtitle="We asked ChatGPT, Claude and Gemini six local buyer questions about Austin. Across the six, 18 firms were named by all three engines, and 12 of them were home builders. One personal injury firm and one real estate agent made all three lists. No startup law firm did.",
    meta_desc="What ChatGPT, Claude and Gemini recommend in Austin: 18 answers to six local buyer questions, and the 18 firms all three engines named, 12 of them home builders.",
    og_desc="Six Austin buyer questions, three AI engines, 18 answers: the 18 firms all three named, and the one question where they named nobody in common.",
    ld_desc="BrandGEO study of 18 answers from ChatGPT, Claude and Gemini to six Austin buyer questions (personal injury, real estate agents, property management, immigration, startup law, home builders), collected November 6, 2026, counting the firms all three engines named.",
    keywords="ai visibility austin, chatgpt austin home builders, best home builders austin ai, austin law firms ai search, austin property management ai, local business ai recommendations austin",
    about=["AI Visibility Research", "Austin", "Local Search", "Engine Comparison"],
    findings=[("18", "firms were named by all three engines across six Austin questions"),
              ("12 of 38", "home builders named by any engine were named by all three"),
              ("0", "startup law firms on all three lists"),
              ("2", "property managers named by all three: 1836 Property Management and Keyrenter")],
    faq=[("Which Austin businesses do AI engines agree on?",
          "In our November 6, 2026 answers, all three engines named 12 home builders, 2 property managers, 2 immigration practices, 1 personal injury firm and 1 real estate agent. On startup law, no firm appeared in all three answers."),
         ("Does being named by one engine mean the others name you?",
          "No. Of 38 home builders the three engines named, 23 were named by one engine only. Each engine has to be checked on its own."),
         ("How were the firms counted?",
          "We took every name an engine put in bold, then checked by hand whether each of the three answers to the same question named that firm anywhere, in bold or in running text. A lawyer named alone counts as the firm only when one of the three answers says the firm is theirs. Labels such as advice headings were removed."),
         ("Is this a ranking of Austin firms?",
          "No. It counts what three engines wrote on one day. It does not say which firm is better, and it does not say why an engine named one firm and not another.")],
    related=[("/bg-016.html", "BG-016", "Cross-Engine Consensus: Three or More AI Engines Shared a Name in 17 of 20 Categories",
              "The wider study of when engines name the same firm."),
             ("/bg-113.html", "BG-113", "How Often AI Engines Put a National Brand Next to Local Property Managers",
              "What happens in property management answers across 20 cities."),
             ("/ai-visibility-for-losangeles.html", "Los Angeles", "AI Visibility in Los Angeles",
              "The same kind of city read, for Los Angeles.")],
    cta_h="See what each engine says about your Austin business",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-119.png",
        kicker="BG-119 · Original Research",
        lines=[[("AI Visibility", "w")], [("in ", "w"), ("Austin", "g")]],
        sub=["Six buyer questions, three engines,",
             "18 answers, November 2026."],
        stats=[("18", "firms named by all three engines", "Austin"),
               ("12 of 38", "home builders on all three lists", "Austin"),
               ("0", "startup law firms on all three", "Austin"),
               ("2", "property managers on all three", "Austin")],
        footer="Most Agreement on Home Builders",
    ),
    body="""  <div class="callout">
    <div class="callout-label">Correction, 27 December 2026</div>
    <p>This article first said that 16 firms were on all three lists and that no personal injury firm or real estate agent was. The corrected count is 18: our first hand read missed one personal injury firm and one real estate agent that all three answers name. The title has changed for the same reason.</p>
  </div>

  <p>Ask three AI engines the same question about Austin and you get three lists. We wanted to know how much those lists overlap, because a business that appears on only one of them is invisible to buyers who use the other two.</p>

  <p>On November 6, 2026 we put six local buyer questions about Austin to ChatGPT, Claude and Gemini: a personal injury law firm, real estate agents, a property management company, an immigration lawyer, a technology startup law firm and a home builder. Then we counted the firms that all three engines named.</p>

  <div class="callout">
    <div class="callout-label">How this was measured, and what it cannot tell you</div>
    <p>18 answers: six questions, three engines (ChatGPT on gpt-5.5, Claude on claude-sonnet-4-6, Gemini on gemini-2.5-flash), all collected on November 6, 2026. We took every name an engine put in bold, then read each of the three answers to the same question to see whether it named that firm anywhere, in bold or in running text. A lawyer named alone counts as the firm only when one of the three answers says the firm is theirs. Headings and advice labels were removed. Firms named after a person are reported as a count, not by name.</p>
    <p>An exact match on bold text alone finds only 6 firms on all three lists, because engines shorten names and Claude grouped several builders in one line. The hand read finds 18. This is one day of answers. It does not rank anyone and it does not say why an engine chose a firm.</p>
  </div>

  <h2>Where the three engines agree</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Question</th><th>Firms named by all three engines</th></tr></thead>
    <tbody>
      <tr><td>Best home builders in Austin</td><td>12</td></tr>
      <tr><td>Top-rated property management companies in Austin</td><td>2</td></tr>
      <tr><td>Best immigration lawyers in Austin</td><td>2</td></tr>
      <tr><td>Best personal injury law firms in Austin</td><td>1</td></tr>
      <tr><td>Best real estate agents for buying a home in Austin</td><td>1</td></tr>
      <tr><td>Best technology startup law firms in Austin</td><td>0</td></tr>
      <tr><td><strong>Total</strong></td><td><strong>18</strong></td></tr>
    </tbody>
  </table>
  </div>

  <p>One of the six questions, startup law, produced no firm in common. There two firms were named by two engines each, never by the third.</p>

  <h2>Home builders: the question with the most overlap</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th></th><th>ChatGPT</th><th>Claude</th><th>Gemini</th><th>All three answers together</th></tr></thead>
    <tbody>
      <tr><td>Home builders named</td><td>20</td><td>16</td><td>29</td><td>38 different builders</td></tr>
    </tbody>
  </table>
  </div>

  <p>Of the 38 builders, 12 were named by all three engines, 3 by two and 23 by one engine only. The twelve include Coventry Homes, Highland Homes, Lennar, Meritage Homes and United Built Homes, plus seven builders that carry a founder's or family name. Gemini gave the longest list, 29 builders, and 14 of them appeared in no other engine's answer.</p>

  <p>So even here, where agreement is strongest, most builders an Austin buyer could hear about depend on which engine they ask.</p>

  <h2>Property management and immigration</h2>

  <p>All three engines named <strong>1836 Property Management</strong> and <strong>Keyrenter Property Management Austin</strong> (Gemini wrote "Keyrenter Austin"). ChatGPT and Claude shared two more property managers that Gemini did not mention.</p>

  <p>For immigration lawyers, two practices appeared in all three answers. Both carry their attorneys' names. In one case Gemini named the attorney rather than the firm, while ChatGPT and Claude named the firm, which is a small reminder that an engine may know you by a person's name and not by your brand.</p>

  <h2>Why counting bold names is not enough</h2>

  <p>Most AI visibility tools, ours included, start by reading the names an engine puts in bold. On these 18 answers that alone finds 6 firms on all three lists; reading the answers finds 18. The gap comes from how engines write names. Claude put "Lennar &amp; D.R. Horton" in a single bold line and did the same with five more builders in two other lines, so a tool reading one name per bold line misses six builders that Claude did name. Gemini wrote "Keyrenter Austin" where the other two wrote "Keyrenter Property Management Austin". And in one immigration answer the firm appears only through its attorney's name.</p>

  <p>For a business owner checking their own visibility, the lesson is simple: search the full answer for your name and its variants, not only the highlighted list.</p>

  <h2>How each engine answered</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th></th><th>ChatGPT</th><th>Claude</th><th>Gemini</th></tr></thead>
    <tbody>
      <tr><td>Average stored answer length, characters</td><td>4,394</td><td>2,826</td><td>4,295</td></tr>
      <tr><td>Bold spans across the six answers</td><td>164</td><td>105</td><td>115</td></tr>
    </tbody>
  </table>
  </div>

  <p>ChatGPT bolded the most, but not every bold span is a firm: 21 of its 164 contain a digit (a rating, a review count or a number inside a label), and others are advice labels. Claude's stored answers stop at about 3,800 characters, so its length is a lower bound. Gemini's longest answer was the home builder one, where it named 29 builders.</p>

  <h2>Personal injury, real estate agents and startup law</h2>

  <p>One personal injury firm and one real estate agent made all three lists. Both carry a person's name, so we count them and do not print them. No startup law firm made all three. The other names in these categories were missing from at least one engine, so being on one engine's list says little about the other two. <a href="/bg-016.html">BG-016</a> looks at when engines agree in general.</p>

  <div class="callout teal">
    <div class="callout-label">What an Austin business should do</div>
    <p>Ask each engine your own buyer question, by name of your trade and "Austin", and note which list you are on. Treat the three as separate channels: outside home builders, no category here had more than two firms on all of them.</p>
    <p>Check how each engine writes your name. If one engine knows you by a founder's name, a shortened brand or an old firm name, make the same name appear on your site, your directory profiles and your Google Business Profile, so every engine can match it to you.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-120", bid="BG-120", date="2026-11-13", date_label="November 13, 2026", read=6,
    tags=["Industry News", "ChatGPT", "Local Search"],
    title="ChatGPT Says Its Search Is a Fifth of Google's. What That Means for a Local Business",
    h1="ChatGPT Says Its Search Is <em>a Fifth of Google's</em>",
    h1_plain="ChatGPT Says Its Search Is a Fifth of Google's",
    subtitle="OpenAI says ChatGPT now handles roughly one search-like query for every five on Google. The number comes with no method and no period. Here is what it does and does not tell a local business, next to what ChatGPT actually says when a buyer asks it for a local firm.",
    meta_desc="OpenAI says ChatGPT's search-like queries are roughly a fifth of Google's. What the claim leaves out, and what ChatGPT said in 120 answers to local buyer questions in our data.",
    og_desc="OpenAI's one-fifth-of-Google claim has no stated method. Next to it: a March 2026 survey of local buyers and what ChatGPT did in 120 of our local answers.",
    ld_desc="BrandGEO analysis of OpenAI's November 2026 claim that ChatGPT's search-like query volume is roughly one fifth of Google's, read next to BrightLocal's 2026 consumer survey and BrandGEO's own counts of ChatGPT answers to local buyer questions in 20 US cities.",
    keywords="chatgpt search volume vs google, chatgpt one fifth of google, chatgpt local business recommendations, chatgpt search share 2026, ai search local businesses, chatgpt weekly users 1.2 billion",
    about=["AI Search", "ChatGPT", "Local Search", "Search Market"],
    findings=[("About 1 in 5", "OpenAI's own estimate of ChatGPT's search-like queries against Google's, given with no method, period or definition"),
              ("1.2 billion", "weekly ChatGPT users OpenAI reported, up from 1 billion in about 60 days"),
              ("31%", "of US consumers used ChatGPT for a local business recommendation in the past year, in BrightLocal's March 2026 survey"),
              ("83 of 120", "ChatGPT answers in our local data told the buyer how to check the firms it named")],
    faq=[("Is ChatGPT search really a fifth the size of Google?",
          "That is OpenAI's own estimate, given at a company dinner and reported by Big Technology on 3 November 2026. The part of the report that is free to read does not define a search-like query, give a period, or say how Google's volume was measured, so it cannot be checked from outside."),
         ("How many people use ChatGPT to find local businesses?",
          "BrightLocal's Local Consumer Review Survey 2026, published in March, found that 31% of 1,002 US adults had used ChatGPT for a local business recommendation in the past 12 months. 45% had used some AI tool for it, up from 6% the year before."),
         ("What does ChatGPT say when someone asks it for a local firm?",
          "In 120 ChatGPT answers to local buyer questions in our July 2026 data, it always named at least one firm, linked out in 119 answers, told the buyer how to check the firms in 83, and gave a street address in only 2."),
         ("Should a local business change anything because of this number?",
          "Not because of the number alone. The more useful test is to ask ChatGPT the question your buyers ask, in your city, and read what it says about you and your competitors.")],
    related=[("/bg-111.html", "BG-111", "How Often AI Engines Tell Buyers to Check a Firm Before Hiring It",
              "ChatGPT gave vetting advice in 83 of its 120 answers, far more than any other engine."),
             ("/bg-109.html", "BG-109", "How Often AI Engines Give a Street Address or Phone Number for the Firms They Name",
              "Where ChatGPT sends a buyer: links almost always, addresses almost never."),
             ("/bg-101.html", "BG-101", "The AI Chat Market Is Not Just a ChatGPT Story Anymore",
              "Why one engine's size is not the whole picture.")],
    cta_h="Read what ChatGPT tells your buyers",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-120.png",
        kicker="BG-120 · Analysis",
        lines=[[("ChatGPT Search,", "w")], [("a Fifth of ", "w"), ("Google?", "g")]],
        sub=["OpenAI's claim, what it leaves out,",
             "and 120 local answers from our data."],
        stats=[("1 in 5", "search-like queries vs Google, OpenAI's estimate", "Reported 3 Nov 2026"),
               ("1.2 billion", "weekly ChatGPT users, per OpenAI", "Up from 1 billion"),
               ("31%", "of US consumers asked ChatGPT for a local business", "BrightLocal, Mar 2026"),
               ("83 of 120", "ChatGPT answers told buyers how to vet firms", "BrandGEO, 20 US cities")],
        footer="A Number Without a Method",
    ),
    body="""  <p>On 2 November 2026, at a company dinner in New York, the product lead for ChatGPT's consumer app said that ChatGPT's volume of search-like queries is now <strong>"roughly one-fifth the volume of queries of Google."</strong> The tech newsletter Big Technology reported it the next day, together with a second figure from OpenAI: weekly users rose from 1 billion to 1.2 billion in about 60 days.</p>

  <p>If you run a local business, the natural question is whether a fifth of your search traffic has quietly moved somewhere you cannot see. The number cannot answer that, and it helps to be clear about why before deciding what to do.</p>

  <div class="callout">
    <div class="callout-label">How this was put together, and what it cannot tell you</div>
    <p>The ChatGPT figures come from <a href="https://www.bigtechnology.com/p/openai-chatgpt-search-is-about-20" target="_blank" rel="noopener">Big Technology's report of 3 November 2026</a>, read on 6 November. They are OpenAI's own numbers, given in conversation and hedged with "roughly". The survey figures come from <a href="https://www.brightlocal.com/research/lcrs-ai-trust/" target="_blank" rel="noopener">BrightLocal's Local Consumer Review Survey 2026</a>, published 10 March 2026, 1,002 US adults. The ChatGPT behaviour figures are our own, from 120 ChatGPT answers to local buyer questions in 20 US cities collected on July 24 and 25, 2026, as published in BG-106 to BG-111.</p>
  </div>

  <h2>What the one-fifth claim leaves out</h2>

  <p>Three things are missing, and each one matters.</p>

  <p><strong>What counts as search-like.</strong> In the part of the report that is free to read, the description is broad: what a user would traditionally have taken to a search engine, including lookups for people, places or things that need up-to-date information, and finance and health questions. That still leaves the counting rule open. A conversation can contain one question or ten follow-ups. The reporter asked exactly that, whether each prompt in a conversation counts as a query, and the answer sits behind the paywall.</p>

  <p><strong>The period and the baseline.</strong> No time window was given for ChatGPT's volume, and no source was named for Google's. The comparison sets one company's own count against a figure for another company's traffic that it did not say where it got.</p>

  <p><strong>Any outside check.</strong> No method was published and no third party has measured it. That does not make it wrong. It makes it a company statement, and it should be read as one.</p>

  <p>The user figure is easier to place. A rise from 1 billion to 1.2 billion weekly users in about 60 days is a rise in people, not in searches. It says how many people open ChatGPT in a week, not what they ask it.</p>

  <h2>What we know about local buyers</h2>

  <p>A survey asks a different question: not how many queries, but how many people. BrightLocal's 2026 survey found:</p>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Finding</th><th>Share of US adults surveyed</th></tr></thead>
    <tbody>
      <tr><td>Used an AI tool for a local business recommendation in the past 12 months</td><td>45% (6% in 2025)</td></tr>
      <tr><td>Used ChatGPT for one</td><td>31%</td></tr>
      <tr><td>Used Google's AI Mode for one</td><td>23%</td></tr>
      <tr><td>Used Google reviews, as BrightLocal reports it</td><td>71% (83% in 2025)</td></tr>
    </tbody>
  </table>
  </div>

  <p>So close to one US adult in three told BrightLocal they had asked ChatGPT for a local business in the past year. That is a better guide for a dentist or a law firm than a share of total queries, most of which have nothing to do with local services.</p>

  <h2>What ChatGPT says when a buyer asks</h2>

  <p>Our own data shows what happens after the question is asked. We put six local buyer questions to five engines in 20 US cities: a personal injury lawyer, real estate agents, a property manager, an immigration lawyer and two questions about each city's economy. Here is ChatGPT's side of it, out of 120 answers.</p>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>What ChatGPT did</th><th>ChatGPT answers (of 120)</th><th>Where we reported it</th></tr></thead>
    <tbody>
      <tr><td>Named at least one firm</td><td>120</td><td>BG-107</td></tr>
      <tr><td>Contained a link</td><td>119</td><td>BG-109</td></tr>
      <tr><td>Named a third-party platform, such as a directory or review site</td><td>91</td><td>BG-106</td></tr>
      <tr><td>Told the buyer how to vet the firms it named</td><td>83</td><td>BG-111</td></tr>
      <tr><td>Quoted a star rating or review count</td><td>28</td><td>BG-108</td></tr>
      <tr><td>Gave a street address for a firm</td><td>2</td><td>BG-109</td></tr>
    </tbody>
  </table>
  </div>

  <p>The pattern is consistent. ChatGPT names firms, points to directories, links out and tells the buyer to check before hiring. It rarely hands over contact details: in our data it gave a street address in 2 answers out of 120, and the four phone numbers it gave belonged to court, referral or legal aid lines, not to firms. A buyer who gets a ChatGPT answer still has to go somewhere else to make contact, and that somewhere is usually your website or a directory profile.</p>

  <h2>So what does the one-fifth number change?</h2>

  <p>Less than the headline suggests, and more than nothing. Even if the estimate is right, it describes all search-like use, not local service searches, and it says nothing about whether those conversations end in a call, a visit or a booking. What it does confirm is that ChatGPT is now a place people go before they choose, and the survey says local buyers are among them.</p>

  <p>For a local firm, that shifts one practical question to the front: when ChatGPT answers the question your buyers ask, are you in the answer, and is what it says about you right? That can be checked directly, which is more than can be said for the one-fifth figure.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>Ask ChatGPT the question your buyers ask, in your city, the way they would phrase it. Note whether you are named, which competitors are named instead, and which directories it points to. Then open those directory profiles and your own site and check that the facts it is likely to repeat are current.</p>
    <p>Do it on more than one engine. In our data the same question got very different kinds of answer from each engine, and Google's AI Mode was used by 23% of the consumers BrightLocal surveyed.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-121", bid="BG-121", date="2026-11-14", date_label="November 14, 2026", read=6,
    tags=["Original Research", "US Cities", "Portland"],
    title="AI Visibility in Portland: Engines Agree on IP Lawyers and Breweries, Not on Agents",
    h1="AI Visibility in Portland: Engines Agree on <em>IP Lawyers and Breweries</em>",
    h1_plain="AI Visibility in Portland: Engines Agree on IP Lawyers and Breweries",
    subtitle="We asked ChatGPT, Claude and Gemini six local buyer questions about Portland, Oregon. 14 firms were named by all three engines, half of them intellectual property law firms. No real estate agent and no immigration firm made all three lists.",
    meta_desc="What ChatGPT, Claude and Gemini recommend in Portland, Oregon: 18 answers to six local buyer questions, and the 14 firms all three engines named.",
    og_desc="Six Portland buyer questions, three AI engines, 18 answers: 7 IP law firms and 4 breweries on all three lists, and no real estate agent.",
    ld_desc="BrandGEO study of 18 answers from ChatGPT, Claude and Gemini to six Portland, Oregon buyer questions (personal injury, real estate agents, property management, immigration, IP and trademark law, craft breweries), collected November 6, 2026, counting the firms all three engines named.",
    keywords="ai visibility portland oregon, chatgpt portland breweries, best craft breweries portland ai, portland ip law firms ai search, portland property management ai, local business ai recommendations portland",
    about=["AI Visibility Research", "Portland", "Local Search", "Engine Comparison"],
    findings=[("14", "firms were named by all three engines across six Portland questions"),
              ("7", "of them are intellectual property and trademark law firms"),
              ("4 of 21", "craft breweries named by any engine were named by all three"),
              ("0", "real estate agents or immigration firms on all three lists")],
    faq=[("Which Portland businesses do AI engines agree on?",
          "In our November 6, 2026 answers, all three engines named 7 intellectual property law firms, 4 craft breweries, 2 personal injury firms and 1 property manager. On real estate agents and immigration lawyers, no firm appeared in all three answers."),
         ("Which breweries did all three engines name?",
          "Breakside Brewery, Great Notion Brewing, Ruse Brewing and Wayfinder Beer. Between them the three engines named 21 different breweries, and 10 of those appeared in only one answer."),
         ("How were the firms counted?",
          "We took every name an engine put in bold, then checked by hand whether each of the three answers to the same question named that firm anywhere, in bold or in running text. Beer names, awards and advice labels were removed."),
         ("Is this a ranking of Portland firms?",
          "No. It counts what three engines wrote on one day. It does not say which firm is better, and it does not say why an engine named one firm and not another.")],
    related=[("/bg-016.html", "BG-016", "Cross-Engine Consensus: Three or More AI Engines Shared a Name in 17 of 20 Categories",
              "The wider study of when engines name the same firm."),
             ("/bg-113.html", "BG-113", "How Often AI Engines Put a National Brand Next to Local Property Managers",
              "What happens in property management answers across 20 cities."),
             ("/ai-visibility-for-losangeles.html", "Los Angeles", "AI Visibility in Los Angeles",
              "The same kind of city read, for Los Angeles.")],
    cta_h="See what each engine says about your Portland business",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-121.png",
        kicker="BG-121 · Original Research",
        lines=[[("AI Visibility", "w")], [("in ", "w"), ("Portland", "g")]],
        sub=["Six buyer questions, three engines,",
             "18 answers, November 2026."],
        stats=[("14", "firms named by all three engines", "Portland"),
               ("7", "IP law firms on all three lists", "Portland"),
               ("4 of 21", "breweries on all three lists", "Portland"),
               ("0", "real estate agents on all three", "Portland")],
        footer="Lawyers and Brewers Agree",
    ),
    body="""  <p>Ask three AI engines the same question about Portland and you get three lists. We wanted to know how much those lists overlap, because a business that appears on only one of them is invisible to buyers who use the other two.</p>

  <p>On November 6, 2026 we put six local buyer questions about Portland, Oregon to ChatGPT, Claude and Gemini: a personal injury law firm, real estate agents, a property management company, an immigration lawyer, an intellectual property and trademark law firm, and a craft brewery. Then we counted the firms that all three engines named.</p>

  <div class="callout">
    <div class="callout-label">How this was measured, and what it cannot tell you</div>
    <p>18 answers: six questions, three engines (ChatGPT on gpt-5.5, Claude on claude-sonnet-4-6, Gemini on gemini-2.5-flash), all collected on November 6, 2026. We took every name an engine put in bold, then read each of the three answers to the same question to see whether it named that firm anywhere, in bold or in running text. Headings, beer names and award labels were removed. Firms named after a person are reported as a count, not by name.</p>
    <p>An exact match on bold text alone finds only 5 firms on all three lists, because engines shorten names, add suffixes such as "IP Group", or mention a firm in a sentence without bold. The hand read finds 14. This is one day of answers. It does not rank anyone and it does not say why an engine chose a firm.</p>
  </div>

  <h2>Where the three engines agree</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Question</th><th>Firms named by all three engines</th></tr></thead>
    <tbody>
      <tr><td>Best intellectual property and trademark law firms in Portland</td><td>7</td></tr>
      <tr><td>Best craft breweries in Portland</td><td>4</td></tr>
      <tr><td>Best personal injury law firms in Portland</td><td>2</td></tr>
      <tr><td>Top-rated property management companies in Portland</td><td>1</td></tr>
      <tr><td>Best real estate agents for buying a home in Portland</td><td>0</td></tr>
      <tr><td>Best immigration lawyers in Portland</td><td>0</td></tr>
      <tr><td><strong>Total</strong></td><td><strong>14</strong></td></tr>
    </tbody>
  </table>
  </div>

  <h2>Intellectual property law: the strongest overlap</h2>

  <p>Seven IP and trademark firms appeared in all three answers. All seven carry the names of founding partners, so we report them as a count. What stands out is how they were named: Gemini put most of them in bold, but mentioned one only in a closing sentence listing "other reputable firms". A buyer reading quickly would see it; a tool that counts bold names would not.</p>

  <h2>Craft breweries: four on every list, ten on only one</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th></th><th>ChatGPT</th><th>Claude</th><th>Gemini</th><th>All three answers together</th></tr></thead>
    <tbody>
      <tr><td>Breweries named</td><td>10</td><td>9</td><td>17</td><td>21 different breweries</td></tr>
    </tbody>
  </table>
  </div>

  <p>All three engines named <strong>Breakside Brewery</strong>, <strong>Great Notion Brewing</strong>, <strong>Ruse Brewing</strong> and <strong>Wayfinder Beer</strong>. Seven more were named by two engines and ten by one only, seven of those by Gemini alone. A brewery outside the shared four was on, at most, two of the three lists.</p>

  <h2>Personal injury and property management</h2>

  <p>Two personal injury firms made all three lists: <strong>Bridge City Law</strong> and one firm named after its founder. In property management, one company did: <strong>Sleep Sound Property Management</strong>. Six more property managers were named by two engines each, so the lists were close in this category without meeting. The same pattern held one level down in personal injury, where two more firms were named by two engines each, and in IP law, where one more firm was named by ChatGPT and Claude but not by Gemini.</p>

  <h2>Why counting bold names is not enough</h2>

  <p>Most AI visibility tools, ours included, start by reading the names an engine puts in bold. On these 18 answers that alone finds 5 firms on all three lists; reading the answers finds 14. Seven of the nine missing firms are in intellectual property law. Gemini wrote three of those firms with an "IP Group" suffix after the name, and it named one only in its closing sentence, without bold. ChatGPT wrote "Breakside" in one place and "Breakside Brewery" in another, and "Wayfinder" next to "Wayfinder Beer". None of these firms is missing from the answers; they are missing from a count that trusts the formatting.</p>

  <p>For a business owner checking their own visibility, the lesson is simple: search the full answer for your name and its variants, not only the highlighted list.</p>

  <h2>How each engine answered</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th></th><th>ChatGPT</th><th>Claude</th><th>Gemini</th></tr></thead>
    <tbody>
      <tr><td>Average stored answer length, characters</td><td>4,924</td><td>2,776</td><td>3,699</td></tr>
      <tr><td>Bold spans across the six answers</td><td>185</td><td>111</td><td>97</td></tr>
    </tbody>
  </table>
  </div>

  <p>ChatGPT bolded the most, 56 spans in the IP law answer alone, but many of its bold spans were descriptive labels such as "IP litigation" or "IP boutique work", not firms. Claude's stored answers stop at about 3,800 characters, so its length is a lower bound. Gemini bolded the least overall, yet it named the most breweries, 17.</p>

  <h2>What does not show up</h2>

  <p>No real estate agent and no immigration firm was named by all three engines. The words "Portland immigration" appeared in all three immigration answers, but no single firm did: the names did not repeat from one engine to the next. <a href="/bg-016.html">BG-016</a> looks at when engines agree in general.</p>

  <div class="callout teal">
    <div class="callout-label">What a Portland business should do</div>
    <p>Ask each engine your own buyer question, by name of your trade and "Portland, Oregon", and note which list you are on. Treat the three as separate channels: even among breweries, 17 of the 21 named were missing from at least one engine.</p>
    <p>Check how each engine writes your name. If one engine adds a suffix, shortens your name or mentions you only in passing, make your full name appear the same way on your site, your directory profiles and your Google Business Profile.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-122", bid="BG-122", date="2026-11-15", date_label="November 15, 2026", read=6,
    tags=["How To", "Google Search Console", "AI Overviews"],
    title="Google Must Show AI Clicks to UK Publishers by December 3. What Search Console Shows You Today",
    h1="What Search Console Shows You About <em>AI Search</em> Today",
    h1_plain="What Search Console Shows You About AI Search Today",
    subtitle="Search Console's generative AI report counts impressions in AI Overviews and AI Mode, and nothing else. The UK competition regulator has told Google to give publishers clicks and click-through rate for its AI features by 3 December. How to read the report now, and what to look for after the deadline.",
    meta_desc="Search Console's AI report shows impressions in AI Overviews and AI Mode, not clicks. The UK CMA wants clicks and CTR by 3 December 2026. How to read it now.",
    og_desc="Today Search Console counts AI impressions only. The UK regulator has given Google until 3 December to add clicks and click-through rate. A short guide to the report as it stands.",
    ld_desc="BrandGEO guide to Google Search Console's generative AI performance report as of November 2026, and to the UK Competition and Markets Authority requirement that Google provide publishers with impressions, clicks and click-through rate for its search AI features by 3 December 2026.",
    keywords="search console ai overviews report, search console ai mode impressions, generative ai performance report, cma google ai clicks december 3, ai overviews clicks search console, google publisher conduct requirement",
    about=["Google Search Console", "AI Overviews", "AI Mode", "Search Regulation"],
    findings=[("Impressions only", "what Search Console's generative AI report counts today, for AI Overviews and AI Mode"),
              ("31 Aug 2026", "the date Google says the report reached all websites worldwide"),
              ("3 Dec 2026", "the CMA's deadline for Google to give publishers impressions, clicks and click-through rate for its AI features"),
              ("3 Jan 2027", "when Google's first compliance report to the CMA is due, covering June to December")],
    faq=[("Does Search Console show clicks from AI Overviews or AI Mode?",
          "Not as their own number today. Google's generative AI report shows impressions, pages, countries, devices and dates. Neither Google's announcement nor its help page describes a click count for AI features."),
         ("What did the UK regulator require?",
          "The Competition and Markets Authority's publisher conduct requirement says Google must give publishers transparency metrics for its search AI features, including impressions, clicks and click-through rate, aggregated across features such as AI Overviews and AI Mode, by 3 December 2026. A page-level control follows within three more months."),
         ("Will the new metrics appear outside the UK?",
          "Nobody outside Google can say yet. The requirement comes from a UK regulator, and as of 2 November Google's search team said it had nothing to announce."),
         ("Why does an impression in an AI answer not tell me enough?",
          "An impression means a link to your site was shown in the AI feature. It does not say what the answer said about you, whether it named a competitor first, or whether anyone clicked. Reading the answers themselves fills the first two gaps.")],
    related=[("/bg-070.html", "BG-070", "Why GEO Cannot Be Tracked With a Pixel, and What to Show Instead",
              "What to report on AI visibility while the clicks are missing."),
             ("/bg-099.html", "BG-099", "What Changed in AI Search This Quarter: Q3 2026",
              "The Q3 changes to AI Overviews and AI Mode that came before this deadline."),
             ("/bg-104.html", "BG-104", "What 'Citation' Actually Means to an AI Model",
              "Why being shown as a link and being used in the answer are different things.")],
    cta_h="See what the AI answers say, not just that you appeared",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-122.png",
        kicker="BG-122 · How To",
        lines=[[("Search Console", "w")], [("and ", "w"), ("AI Clicks", "g")]],
        sub=["What the AI report shows today,",
             "and what changes after 3 December."],
        stats=[("Impressions", "the only AI metric Search Console shows today", "Google, Jun 2026"),
               ("31 Aug", "report live for all websites worldwide", "Google Search Central"),
               ("3 Dec", "CMA deadline for AI clicks and CTR", "UK publisher rules"),
               ("3 Jan 2027", "first compliance report due", "Covers June to December")],
        footer="Before the Deadline",
    ),
    body="""  <p>If you have opened Search Console in the past few months, you may have seen a separate report for generative AI. It tells you how often links to your site appeared in Google's AI Overviews and AI Mode. It does not tell you how often anyone clicked them.</p>

  <p>That may change soon, at least in the UK. The Competition and Markets Authority has told Google to give publishers impressions, clicks and click-through rate for its search AI features, and it set <strong>3 December 2026</strong> as the date. Here is what the report shows today, how to read it, and what to check once the deadline passes.</p>

  <div class="callout">
    <div class="callout-label">Sources, and what they cannot tell you</div>
    <p>We read <a href="https://developers.google.com/search/blog/2026/06/gen-ai-performance-reports" target="_blank" rel="noopener">Google's announcement of the report</a> (3 June 2026), <a href="https://support.google.com/webmasters/answer/16984139" target="_blank" rel="noopener">the Search Console help page for it</a>, <a href="https://assets.publishing.service.gov.uk/media/6a7195d7aec8358a34958bfa/Publisher_conduct_requirement_-_3_Aug_2026.pdf" target="_blank" rel="noopener">the CMA's summary of the publisher conduct requirement</a>, and <a href="https://www.searchenginejournal.com/google-ai-click-reporting-uk-deadline/595663/" target="_blank" rel="noopener">Search Engine Journal's report of 2 November 2026</a>, all on 6 November 2026. Nobody outside Google knows yet what the new metrics will look like, where they will appear, or whether they will reach accounts outside the UK.</p>
  </div>

  <h2>What the report shows today</h2>

  <p>Google announced the generative AI performance report on 3 June 2026, first for a test group of sites. By its own note, it reached all websites worldwide on 31 August 2026.</p>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Question</th><th>What Google's pages say</th></tr></thead>
    <tbody>
      <tr><td>Which features</td><td>AI Overviews and AI Mode in Search; generative AI features in Discover have their own report</td></tr>
      <tr><td>Which metric</td><td>Impressions: how often links to your site were shown in a generative AI feature</td></tr>
      <tr><td>Broken down by</td><td>Pages, countries, devices (Search only) and dates</td></tr>
      <tr><td>Clicks</td><td>Not described on either page</td></tr>
      <tr><td>Counting rule</td><td>Several results from your site inside one AI feature count as one impression</td></tr>
      <tr><td>Left out</td><td>Search Labs experiments</td></tr>
    </tbody>
  </table>
  </div>

  <p>Google also says the same data is still included in the overall Performance report. So an AI impression is not new traffic on top of your normal numbers. It is part of them, shown again in its own view.</p>

  <h2>How to read it without fooling yourself</h2>

  <p><strong>Start with pages, not totals.</strong> The page breakdown tells you which of your URLs Google shows inside AI answers. Check whether they are the pages you would want a buyer to land on. A page you would never send a buyer to, such as an old blog post or an outdated price list, showing up there is worth noticing.</p>

  <p><strong>Compare with the same pages' clicks.</strong> Open the normal Performance report for the same pages and period. If a page has many AI impressions and the same clicks as before, the report alone cannot tell you whether the AI answer replaced the click or simply added a mention.</p>

  <p><strong>Mind the small print.</strong> The help page lists limits worth knowing before you put a number in a client report: the newest days are preliminary and shown as a dotted line; chart and table totals can differ; values shown as "~" or "-" download as zeros in an export; tables stop at 1,000 rows; and the report may not appear at all for a site with too few AI impressions or one that has excluded itself from these features.</p>

  <h2>What the UK regulator asked for</h2>

  <p>The CMA's publisher conduct requirement says Google must give publishers transparency metrics for search AI features, including <strong>impressions, clicks and click-through rate</strong>, aggregated across features such as AI Overviews and AI Mode, along with referral data so publishers can judge the traffic those features send. The deadline is 3 December 2026. Google then has three more months to build a page-level control, and the CMA says it expects changes to start sooner.</p>

  <p>According to Search Engine Journal, Google's first compliance report covers 3 June to 3 December and is due on 3 January 2027. Asked about adding AI click data to Search Console, Google's search team said it had "nothing to announce yet".</p>

  <h2>What to look for after 3 December</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Check</th><th>Why it matters</th></tr></thead>
    <tbody>
      <tr><td>Does a clicks column appear in the generative AI report?</td><td>It is the number the requirement names and the one missing today</td></tr>
      <tr><td>Is it visible on a site outside the UK?</td><td>The requirement is British; a worldwide rollout is Google's choice</td></tr>
      <tr><td>Is AI Mode reported apart from AI Overviews?</td><td>The requirement allows figures aggregated across features</td></tr>
      <tr><td>Does the page-level control appear by early March 2027?</td><td>It is the second step of the same requirement</td></tr>
    </tbody>
  </table>
  </div>

  <p>Write down your current AI impression numbers for your main pages before the deadline. If clicks arrive, you will want a before and after, measured the same way.</p>

  <h2>What neither version will tell you</h2>

  <p>Even with clicks, the report measures links. It will not show what the AI answer said about you, which competitors it named next to you, or whether it got your hours, fees or address right. For a local business those are often the parts that decide the call. Our own studies of 591 AI answers to local buyer questions found engines quoting star ratings, years in business and fees for the firms they named, and in some cases naming no firm at all. None of that shows up as an impression.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>This week: open the generative AI report, note the pages that collect AI impressions and their numbers, and keep a copy. After 3 December: check whether clicks and click-through rate appear, and whether they appear for your country.</p>
    <p>Alongside it: ask the engines the questions your buyers ask and read the answers. Search Console tells you that you were shown. Only the answer tells you how you were described.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-123", bid="BG-123", date="2026-11-16", date_label="November 16, 2026", read=7,
    tags=["Original Research", "US Cities", "Engine Comparison"],
    title="What Each AI Engine Tells a Buyer About a Local Firm: A Scorecard From Our Eight Studies",
    h1="What Each AI Engine Tells a Buyer <em>About a Local Firm</em>",
    h1_plain="What Each AI Engine Tells a Buyer About a Local Firm",
    subtitle="Eight studies, one set of 591 answers to local buyer questions in 20 US cities, five engines. Put side by side, each engine has a clear habit: Google AI Mode gives addresses, ChatGPT gives vetting advice, Claude and Gemini give facts about the firm, Perplexity gives the least.",
    meta_desc="One table from eight BrandGEO studies: what ChatGPT, Claude, Gemini, Perplexity and Google AI Mode each tell a buyer about a local firm, across 591 answers in 20 US cities.",
    og_desc="Addresses, ratings, vetting advice, firm facts, directories: what each of five AI engines gives a buyer looking for a local professional, from 591 answers in 20 US cities.",
    ld_desc="BrandGEO comparison of ChatGPT, Claude, Gemini, Perplexity and Google AI Mode built from eight published studies (BG-106 to BG-113) of 591 answers to local professional-services questions across 20 US cities.",
    keywords="chatgpt vs gemini vs claude local businesses, which ai engine is best for local search, perplexity vs google ai mode, ai engines compared local professionals, ai search engine comparison 2026",
    about=["AI Visibility Research", "Engine Comparison", "Local Search", "Professional Services"],
    findings=[("77 of 111", "Google AI Mode answers gave a street address; Gemini gave one in 0 of 120"),
              ("83 of 120", "ChatGPT answers told the buyer how to vet the firms; Google AI Mode did so in 8 of 111"),
              ("96 of 120", "Claude answers stated a fact about a firm, such as years in business; Perplexity did so in 9"),
              ("15 of 120", "Perplexity answers named no firm at all; every other engine always named one")],
    faq=[("Which AI engine is best for finding a local professional?",
          "It depends on what the buyer needs next. In our 591 answers, Google AI Mode was the one that gave addresses and ratings, ChatGPT the one that explained how to check a firm, and Claude and Gemini the ones that described the firms. Perplexity gave the least of each."),
         ("Where do these numbers come from?",
          "From eight BrandGEO studies, BG-106 to BG-113, all run on the same 591 answers: six local buyer questions in 20 US cities, put to five engines on July 24 and 25, 2026. Each cell in the tables is copied from the study named next to it."),
         ("Does one engine recommend more firms than another?",
          "We did not count firms per answer, because our automatic firm lists miss bullet lists, as BG-107 explains. What we can say is that four engines named at least one firm in every answer, and Perplexity named none in 15 of 120."),
         ("Should a local firm track every engine?",
          "If buyers use them, yes, and separately. The same question got a different kind of answer from each engine, so an average across engines hides what any one of them says about you.")],
    related=[("/bg-106.html", "BG-106", "The Directories AI Engines Name When They Recommend Local Professionals",
              "The first of the eight studies: which platforms engines lean on."),
             ("/bg-112.html", "BG-112", "The Facts AI Engines Attach to the Local Firms They Recommend",
              "The firm facts behind the Claude and Gemini column."),
             ("/bg-016.html", "BG-016", "Cross-Engine Consensus: Three or More AI Engines Shared a Name in 17 of 20 Categories",
              "When engines agree on the same firm, and when they do not.")],
    cta_h="See what each engine says about your firm",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-123.png",
        kicker="BG-123 · Original Research",
        lines=[[("Five AI Engines,", "w")], [("One ", "w"), ("Scorecard", "g")]],
        sub=["Eight studies, 591 local answers,",
             "20 US cities."],
        stats=[("77 of 111", "Google AI Mode answers gave an address", "BG-109"),
               ("83 of 120", "ChatGPT answers gave vetting advice", "BG-111"),
               ("96 of 120", "Claude answers stated a firm fact", "BG-112"),
               ("15 of 120", "Perplexity answers named no firm", "BG-107")],
        footer="Each Engine Has a Habit",
    ),
    body="""  <p>Between 28 October and 6 November we published eight studies on how AI engines answer local buyer questions. Each one looked at a single thing: directories, empty answers, star ratings, addresses, fees, vetting advice, firm facts, national brands. Read one at a time, they each show a gap between engines. Read together, they show something more useful: each engine has a habit, and it is the same habit from study to study.</p>

  <p>This page puts the eight side by side. There is no new data in it. Every number below is copied from the study named in the table, so you can follow any cell back to its method.</p>

  <div class="callout">
    <div class="callout-label">How this was measured, and what it cannot tell you</div>
    <p>All eight studies read the same answers: six local buyer questions in each of 20 US cities (a personal injury lawyer, real estate agents, a property manager, an immigration lawyer and two questions about each city's economy), put to ChatGPT, Claude, Gemini, Perplexity and Google AI Mode on July 24 and 25, 2026. 591 answers came back usable: 120 per engine, 111 for Google AI Mode.</p>
    <p>One correction since then: on 6 November an admin refresh deleted six Los Angeles ChatGPT answers from that set, so rerunning the studies' queries today returns 585 answers. The published figures below stand as published. These are counts of what engines wrote in one collection run in July. They do not say why an engine answered as it did, and they do not rank anyone.</p>
  </div>

  <h2>The scorecard</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Engine</th><th>Named a directory or review site</th><th>Quoted a rating or review count</th><th>Gave a street address</th><th>Gave vetting advice</th><th>Stated a fact about a firm</th></tr></thead>
    <tbody>
      <tr><td>Google AI Mode (111)</td><td>88 (79%)</td><td>57 (51%)</td><td>77 (69%)</td><td>8 (7%)</td><td>87 (78%)</td></tr>
      <tr><td>ChatGPT (120)</td><td>91 (76%)</td><td>28 (23%)</td><td>2 (2%)</td><td>83 (69%)</td><td>48 (40%)</td></tr>
      <tr><td>Claude (120)</td><td>85 (71%)</td><td>20 (17%)</td><td>14 (12%)</td><td>16 (13%)</td><td>96 (80%)</td></tr>
      <tr><td>Gemini (120)</td><td>68 (57%)</td><td>31 (26%)</td><td>0</td><td>29 (24%)</td><td>89 (74%)</td></tr>
      <tr><td>Perplexity (120)</td><td>58 (48%)</td><td>50 (42%)</td><td>10 (8%)</td><td>9 (8%)</td><td>9 (8%)</td></tr>
      <tr><td>Study</td><td><a href="/bg-106.html">BG-106</a></td><td><a href="/bg-108.html">BG-108</a></td><td><a href="/bg-109.html">BG-109</a></td><td><a href="/bg-111.html">BG-111</a></td><td><a href="/bg-112.html">BG-112</a></td></tr>
    </tbody>
  </table>
  </div>

  <p>"Stated a fact about a firm" means at least one of the five kinds of fact counted in BG-112: years in business, a track record in dollars or counts, board certification, ownership, or a former judge, prosecutor or officer on the team. "Vetting advice" means telling the buyer to check a license or bar record, read reviews, interview several firms or ask set questions, as defined in BG-111.</p>

  <h2>Each engine's habit</h2>

  <p><strong>Google AI Mode hands over the details.</strong> It gave a street address in 77 of 111 answers, quoted a rating or review count in 57, and linked out in every answer. It almost never told the buyer to check anything: 8 answers. It reads like a listings page with a summary on top.</p>

  <p><strong>ChatGPT tells the buyer how to choose.</strong> Vetting advice in 83 of 120 answers, and 30 of the 39 answers in the whole set that said to check a license or bar record. It linked out in 119 answers but gave a street address in only 2. In real estate it was the only engine to tell buyers to ask how the buyer's agent is paid, in 15 of 20 answers (<a href="/bg-110.html">BG-110</a>).</p>

  <p><strong>Claude and Gemini describe the firms.</strong> Claude stated a firm fact in 96 of 120 answers and Gemini in 89, mostly years in business. Neither gave many addresses; Gemini gave none, and it contained no links in any answer. Gemini told the buyer to interview several firms in 21 answers (BG-111).</p>

  <p><strong>Perplexity gives the least of each.</strong> It was the only engine that sometimes named nobody: 15 of 120 answers had no firm in them, 10 of those about real estate agents (<a href="/bg-107.html">BG-107</a>). It stated a firm fact in 9 answers and gave vetting advice in 9. Its one strong column is ratings: 50 answers quoted a rating or review count, including 14 of its 20 immigration answers, most of those a 5.0 from a lawyer directory (<a href="/bg-108.html">BG-108</a>).</p>

  <h2>Property management, side by side</h2>

  <p>Two of the studies looked only at the 99 property management answers.</p>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Engine</th><th>Named a national brand next to local firms</th><th>Quoted a management fee percentage</th></tr></thead>
    <tbody>
      <tr><td>Perplexity</td><td>15 of 20</td><td>0 of 20</td></tr>
      <tr><td>Gemini</td><td>13 of 20</td><td>4 of 20</td></tr>
      <tr><td>Google AI Mode</td><td>13 of 19</td><td>2 of 19</td></tr>
      <tr><td>Claude</td><td>12 of 20</td><td>7 of 20</td></tr>
      <tr><td>ChatGPT</td><td>10 of 20</td><td>7 of 20</td></tr>
      <tr><td>Study</td><td><a href="/bg-113.html">BG-113</a></td><td><a href="/bg-110.html">BG-110</a></td></tr>
    </tbody>
  </table>
  </div>

  <p>Perplexity, which gave the fewest facts overall, was the engine most likely to put a national brand next to the local firms in this category. ChatGPT and Claude were the ones that put a number on the fee.</p>

  <h2>What the scorecard does not say</h2>

  <p>It does not say which engine is right. A street address can be out of date, a 5.0 rating can come from three reviews, and vetting advice can be generic. It also does not say which engine buyers use most; that is a survey question, not something these answers can show. And it is one run in July: engines change, and we have not yet measured these 20 cities a second time on the same footing.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>Check each engine for the thing it tends to repeat. On Google AI Mode, your address, phone and rating. On ChatGPT, the directories and license records it sends buyers to. On Claude and Gemini, your years in business and track record. On Perplexity, whether you are named at all.</p>
    <p>Keep the engines apart when you track them. An average across five engines would blur exactly the differences this table shows.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-124", bid="BG-124", date="2026-11-17", date_label="November 17, 2026", modified="2026-12-27", read=6,
    tags=["Original Research", "US Cities", "Las Vegas"],
    title="AI Visibility in Las Vegas: Engines Agree on Gaming Lawyers, Not on Event Planners",
    h1="AI Visibility in Las Vegas: Engines Agree on <em>Gaming Lawyers, Not Event Planners</em>",
    h1_plain="AI Visibility in Las Vegas: Engines Agree on Gaming Lawyers, Not Event Planners",
    subtitle="We asked ChatGPT, Claude and Gemini six local buyer questions about Las Vegas. 14 firms were named by all three engines, 5 of them gaming law firms. Of 30 event and convention companies the engines named, only one was on all three lists.",
    meta_desc="What ChatGPT, Claude and Gemini recommend in Las Vegas: 18 answers to six local buyer questions, and the 14 firms all three engines named.",
    og_desc="Six Las Vegas buyer questions, three AI engines, 18 answers: 5 gaming law firms on all three lists, and 1 event company out of 30.",
    ld_desc="BrandGEO study of 18 answers from ChatGPT, Claude and Gemini to six Las Vegas buyer questions (personal injury, real estate agents, property management, immigration, gaming and casino law, event and convention planning), collected November 6, 2026, counting the firms all three engines named.",
    keywords="ai visibility las vegas, chatgpt las vegas event planners, las vegas gaming law firms ai, las vegas property management ai, convention planning companies las vegas ai search, local business ai recommendations las vegas",
    about=["AI Visibility Research", "Las Vegas", "Local Search", "Engine Comparison"],
    findings=[("14", "firms were named by all three engines across six Las Vegas questions"),
              ("5 of 15", "gaming law firms named by any engine were named by all three"),
              ("1 of 30", "event and convention companies was named by all three"),
              ("0", "immigration firms on all three lists")],
    faq=[("Which Las Vegas businesses do AI engines agree on?",
          "In our November 6, 2026 answers, all three engines named 5 gaming law firms, 3 personal injury firms, 3 property managers, one agent and one brokerage, and one event company, A to Z Events. No immigration firm appeared in all three answers."),
         ("Why do engines agree on gaming lawyers and not on event planners?",
          "We can only count what they wrote, not why. Gaming law produced a short list in every answer, 7 to 10 firms, and five names repeated. Event planning produced long lists, 10 to 17 companies per engine, and only one name repeated."),
         ("How were the firms counted?",
          "We took every name an engine put in bold, then checked by hand whether each of the three answers to the same question named that firm anywhere, in bold or in running text. Rankings, numbering and advice labels were removed."),
         ("Is this a ranking of Las Vegas firms?",
          "No. It counts what three engines wrote on one day. It does not say which firm is better, and it does not say why an engine named one firm and not another.")],
    related=[("/bg-016.html", "BG-016", "Cross-Engine Consensus: Three or More AI Engines Shared a Name in 17 of 20 Categories",
              "The wider study of when engines name the same firm."),
             ("/bg-113.html", "BG-113", "How Often AI Engines Put a National Brand Next to Local Property Managers",
              "What happens in property management answers across 20 cities."),
             ("/ai-visibility-for-losangeles.html", "Los Angeles", "AI Visibility in Los Angeles",
              "The same kind of city read, for Los Angeles.")],
    cta_h="See what each engine says about your Las Vegas business",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-124.png",
        kicker="BG-124 · Original Research",
        lines=[[("AI Visibility", "w")], [("in ", "w"), ("Las Vegas", "g")]],
        sub=["Six buyer questions, three engines,",
             "18 answers, November 2026."],
        stats=[("14", "firms named by all three engines", "Las Vegas"),
               ("5 of 15", "gaming law firms on all three lists", "Las Vegas"),
               ("1 of 30", "event companies on all three lists", "Las Vegas"),
               ("0", "immigration firms on all three", "Las Vegas")],
        footer="Six Questions, 14 Firms in Common",
    ),
    body="""  <div class="callout">
    <div class="callout-label">Correction, 27 December 2026</div>
    <p>This article first said that 12 firms were on all three lists. The corrected count is 14: our first hand read missed one personal injury firm and one property manager that all three answers name. In event planning, seven companies were named by two engines and 22 by one only, not eight and 21.</p>
  </div>

  <p>Ask three AI engines the same question about Las Vegas and you get three lists. We wanted to know how much those lists overlap, because a business that appears on only one of them is invisible to buyers who use the other two.</p>

  <p>On November 6, 2026 we put six local buyer questions about Las Vegas to ChatGPT, Claude and Gemini: a personal injury law firm, real estate agents, a property management company, an immigration lawyer, a gaming and casino law firm, and an event and convention planning company. Then we counted the firms that all three engines named.</p>

  <div class="callout">
    <div class="callout-label">How this was measured, and what it cannot tell you</div>
    <p>18 answers: six questions, three engines (ChatGPT on gpt-5.5, Claude on claude-sonnet-4-6, Gemini on gemini-2.5-flash), all collected on November 6, 2026. We took every name an engine put in bold, then read each of the three answers to the same question to see whether it named that firm anywhere, in bold or in running text. Rankings such as "Band 1", numbering and advice labels were removed. Firms named after a person are reported as a count, not by name.</p>
    <p>An exact match on bold text alone finds only 3 firms on all three lists. The hand read finds 14. This is one day of answers. It does not rank anyone and it does not say why an engine chose a firm.</p>
  </div>

  <h2>Where the three engines agree</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Question</th><th>Firms named by all three engines</th></tr></thead>
    <tbody>
      <tr><td>Best gaming and casino law firms in Las Vegas</td><td>5</td></tr>
      <tr><td>Best personal injury law firms in Las Vegas</td><td>3</td></tr>
      <tr><td>Best real estate agents for buying a home in Las Vegas</td><td>2</td></tr>
      <tr><td>Top-rated property management companies in Las Vegas</td><td>3</td></tr>
      <tr><td>Best event and convention planning companies in Las Vegas</td><td>1</td></tr>
      <tr><td>Best immigration lawyers in Las Vegas</td><td>0</td></tr>
      <tr><td><strong>Total</strong></td><td><strong>14</strong></td></tr>
    </tbody>
  </table>
  </div>

  <h2>Gaming law: short lists that overlap</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th></th><th>ChatGPT</th><th>Claude</th><th>Gemini</th><th>All three answers together</th></tr></thead>
    <tbody>
      <tr><td>Gaming law firms named</td><td>7</td><td>8</td><td>10</td><td>15 different firms</td></tr>
    </tbody>
  </table>
  </div>

  <p>Each engine named a short list, and five firms appeared in all three. All five carry the names of founding partners, so we report them as a count. One of them shows how fragile the match can be: Claude named it under another firm's name, with the old name in brackets after "formerly", and Gemini mentioned it only in a sentence about one of its former lawyers. A reader would recognize it; a count of bold names would not. In Gemini's answer one of the five appears only as a lawyer's former firm, so counted as recommendations the total would be four. Nine more firms were named by one engine only.</p>

  <h2>Event and convention planning: thirty names, one in common</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th></th><th>ChatGPT</th><th>Claude</th><th>Gemini</th><th>All three answers together</th></tr></thead>
    <tbody>
      <tr><td>Event and convention companies named</td><td>12</td><td>10</td><td>17</td><td>30 different companies</td></tr>
    </tbody>
  </table>
  </div>

  <p>This is one of the two questions written for this city, and the one where the engines agreed least. Between them they named 30 companies. Only <strong>A to Z Events</strong> appeared in all three answers. Seven more were named by two engines and 22 by one engine only. Gemini gave the longest list, 17.</p>

  <h2>Property management, real estate and injury law</h2>

  <p>All three engines named <strong>Five Star Property Management</strong>, <strong>Avalon Realty &amp; Oaktree Management</strong> and a third property manager that carries a person's name. In real estate, one agent and one brokerage made all three lists; in personal injury, three firms did, all named after their founders.</p>

  <h2>Gaming law against event planning, side by side</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th></th><th>Gaming law</th><th>Event and convention planning</th></tr></thead>
    <tbody>
      <tr><td>Different names across the three answers</td><td>15</td><td>30</td></tr>
      <tr><td>Named by all three engines</td><td>5 (33%)</td><td>1 (3%)</td></tr>
      <tr><td>Named by two engines</td><td>1 (7%)</td><td>7 (23%)</td></tr>
      <tr><td>Named by one engine only</td><td>9 (60%)</td><td>22 (73%)</td></tr>
    </tbody>
  </table>
  </div>

  <p>Even in gaming law, where the engines agreed most, six of every ten names appeared in a single answer. In event planning it was 22 of 30. A business on one list and absent from the other two is the normal case in both categories, and the practical difference is only how often the third list also carries you.</p>

  <h2>Immigration: no overlap at all</h2>

  <p>No immigration firm was named by all three engines, whether we counted exact bold matches or read the answers by hand. That does not mean the engines gave empty answers. It means that for this question, in this city, on this day, no firm was common to all three lists, so what a buyer saw depended on the engine they used.</p>

  <h2>Why counting bold names is not enough</h2>

  <p>Most AI visibility tools, ours included, start by reading the names an engine puts in bold. Here that finds 3 firms on all three lists; reading the answers finds 14. Engines shorten names, add a city, put a firm inside a ranking line, or mention it in a sentence without bold. For a business owner checking their own visibility, search the full answer for your name and its variants, not only the highlighted list.</p>

  <h2>How each engine answered</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th></th><th>ChatGPT</th><th>Claude</th><th>Gemini</th></tr></thead>
    <tbody>
      <tr><td>Average stored answer length, characters</td><td>4,253</td><td>2,892</td><td>3,578</td></tr>
      <tr><td>Bold spans across the six answers</td><td>117</td><td>101</td><td>78</td></tr>
    </tbody>
  </table>
  </div>

  <p>Claude's stored answers stop at about 3,800 characters, so its length is a lower bound. No immigration firm was named by all three engines.</p>

  <div class="callout teal">
    <div class="callout-label">What a Las Vegas business should do</div>
    <p>Ask each engine your own buyer question, by name of your trade and "Las Vegas", and note which list you are on. Treat the three as separate channels: in event planning, 29 of 30 companies were missing from at least one engine.</p>
    <p>If your firm changed its name or merged, check that every engine has caught up, and that your old and new names point to the same place on your site and your directory profiles.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-125", bid="BG-125", date="2026-11-18", date_label="November 18, 2026", read=6,
    tags=["Research Review", "AI Agents", "GEO Risk"],
    title="Can a Business Game an AI Recommendation? What an EMNLP 2026 Study Measured",
    h1="Can a Business <em>Game</em> an AI Recommendation?",
    h1_plain="Can a Business Game an AI Recommendation?",
    subtitle="A paper at EMNLP 2026 tested 22 ways of rewriting web content to push AI shopping agents toward flawed products. It worked, by as much as 83 percentage points, and simple defences only partly undid it. What that means for the line between making true facts easy to find and manipulating an agent.",
    meta_desc="SafeGEO, an EMNLP 2026 paper, found GEO rewrites raised flawed products' odds of being recommended by AI agents by up to 83.2 points. What it means for local firms.",
    og_desc="22 attack types, 600 recommendation cases: rewritten content pushed flawed products into AI agents' picks by up to 83.2 points. Where honest optimization ends.",
    ld_desc="BrandGEO review of SafeGEO, an EMNLP 2026 paper measuring how generative engine optimization attacks can push AI recommendation agents toward flawed products, and what it implies for businesses that want to be recommended by AI engines.",
    keywords="safegeo emnlp 2026, can you manipulate ai recommendations, generative engine optimization risks, geo attacks recommendation agents, ai shopping agent manipulation, ethical geo",
    about=["Generative Engine Optimization", "AI Agents", "AI Safety Research", "Recommendation Systems"],
    findings=[("22", "kinds of GEO attack the SafeGEO study built, tested on 600 recommendation cases"),
              ("Up to 83.2 points", "how much the attacks raised a flawed product's chance of entering an AI agent's recommendation set"),
              ("Up to 39.2 points", "how much simple defences on the agent's side cut the harmful promotion"),
              ("Not restored", "the defences did not bring the agent back to how it chose without the attacks")],
    faq=[("What is SafeGEO?",
          "A study presented at EMNLP 2026, a major natural language processing conference, in October 2026. It measures whether rewriting web content for generative engines can push AI recommendation agents to recommend flawed products, and whether simple defences stop it."),
         ("Did the manipulation work?",
          "In the study's setting, yes. Across 22 kinds of attack and 600 recommendation cases, the chance that a flawed target product entered the agent's recommendation set rose by as much as 83.2 percentage points."),
         ("Can AI engines defend against it?",
          "Partly. Simple defences on the agent's side reduced the harmful promotion by as much as 39.2 points but did not restore the agent's choices to what they were without the attacks."),
         ("Does this apply to lawyers, agents and other local firms?",
          "Not directly. The study tested products in recommendation cases, not local service firms in live AI answers. The lesson that carries over is about the difference between stating true facts clearly and writing content to mislead an agent.")],
    related=[("/bg-082.html", "BG-082", "What the Princeton GEO Paper Actually Tested",
              "The paper that started GEO research, and what its gains did and did not show."),
             ("/bg-112.html", "BG-112", "The Facts AI Engines Attach to the Local Firms They Recommend",
              "The plain facts engines repeat next to a firm's name."),
             ("/bg-083.html", "BG-083", "What to Fix on a Product Page Before an AI Shopping Agent Can Recommend It",
              "The honest version: making real product facts readable for an agent.")],
    cta_h="Check what the engines say about you, accurately",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-125.png",
        kicker="BG-125 · Research Review",
        lines=[[("Gaming an AI", "w")], [("Recommendation", "g")]],
        sub=["What the SafeGEO study at EMNLP 2026",
             "measured, and where the line is."],
        stats=[("22", "kinds of GEO attack tested", "600 recommendation cases"),
               ("+83.2 pts", "most a flawed product's odds rose", "SafeGEO, EMNLP 2026"),
               ("-39.2 pts", "most simple defences cut it", "Agent-side defences"),
               ("Not restored", "defences did not undo the attacks", "Per the paper's abstract")],
        footer="Where Optimization Ends",
    ),
    body="""  <p>Most of what is written about generative engine optimization, GEO, assumes the goal is fair: help an AI engine find and understand the facts about your business. A paper presented at EMNLP 2026 in October asked the uncomfortable version of the question. If content is rewritten to push an AI agent toward a product, can it push the agent toward a bad one?</p>

  <p>The answer, in the study's setting, was yes. And the defences the researchers tried only partly fixed it.</p>

  <div class="callout">
    <div class="callout-label">What we read, and what it cannot tell you</div>
    <p>The paper is <a href="https://aclanthology.org/2026.emnlp-main.603/" target="_blank" rel="noopener">"SafeGEO: Understanding Generative Engine Optimization Risks in Recommendation Agents"</a>, in the main proceedings of EMNLP 2026, held in Budapest. We read its listing and abstract on 6 November 2026 and report only what those state. We have not reproduced the experiments, and we do not describe the individual attack types, because the abstract does not. The study is about products and recommendation agents. It did not test local service firms or live answers from ChatGPT, Gemini or any other public engine.</p>
  </div>

  <h2>What the study measured</h2>

  <p>The setting is an AI recommendation agent: a system that reads sources about products and picks a set to recommend to a user. The researchers rewrote the sources using generative engine optimization, meaning content changed specifically to gain visibility in AI systems, and checked whether the agent still made choices that served the user.</p>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>What was measured</th><th>Result, as the abstract states it</th></tr></thead>
    <tbody>
      <tr><td>Kinds of GEO attack built</td><td>22</td></tr>
      <tr><td>Recommendation cases tested</td><td>600</td></tr>
      <tr><td>Change in a flawed product's chance of entering the recommendation set</td><td>Up by as much as 83.2 percentage points</td></tr>
      <tr><td>Effect of simple defences on the agent's side</td><td>Harmful promotion down by as much as 39.2 points</td></tr>
      <tr><td>Did the defences restore the agent's choices without GEO?</td><td>No</td></tr>
    </tbody>
  </table>
  </div>

  <p>Two things in that table deserve a second look. First, "up to" means the largest effect across the attacks and cases, not the typical one. Second, the target was a flawed product, one that should not have been recommended. The study was not measuring whether optimization helps a good product get noticed. It was measuring whether it can make an agent recommend something that is worse for the user.</p>

  <h2>Two kinds of optimization</h2>

  <p>The study draws a line that anyone working on AI visibility should keep in view. On one side is making true facts easy to find: your services, prices, location, credentials, written plainly where an engine can read them. On the other is writing content whose purpose is to change the engine's choice regardless of whether you are the better choice.</p>

  <p>Our own studies of 591 AI answers to local buyer questions show what engines actually repeat about local firms. In BG-112, 329 answers stated at least one plain fact about a firm, most often how long it had been in business. In BG-108, 186 answers quoted a star rating or review count, and 86% of the ratings quoted were 4.5 or higher. Those are the facts that end up in front of a buyer. The honest work is making sure they are true and current.</p>

  <p>The SafeGEO result is a reminder of what the other side looks like at its strongest: in a test setting, content written to steer an agent moved its picks a long way.</p>

  <h2>Why manipulation is a risk to the business that does it</h2>

  <p>The study already tests the agent's side: simple defences cut harmful promotion by as much as 39.2 points. Our reading, not the paper's: research like this is published so that defences get built, and content written to game today's agent is aimed at a target that is being studied. A tactic that works now can stop working, or start counting against you, without notice.</p>

  <p>There is also the buyer. A local firm recommended on the strength of claims it cannot back up meets the buyer in person. In <a href="https://www.brightlocal.com/research/lcrs-ai-trust/" target="_blank" rel="noopener">BrightLocal's 2026 consumer survey</a>, 97% of people who used AI for local recommendations said they sometimes double check them against real reviews. A recommendation won by steering is one the buyer may check and reject.</p>

  <h2>How this fits with earlier GEO research</h2>

  <p>The paper most GEO advice still rests on is the 2023 Princeton study, which tested nine content changes on its own benchmark, GEO-bench, and found a measured gain for five of them, including adding statistics and adding quotations. We went through it technique by technique in BG-082. SafeGEO looks at the same lever from the other side: if content changes can raise visibility, they can raise it for the wrong product too. Both studies run in controlled settings, and neither tells you what a given public engine will do with your page tomorrow.</p>

  <p>The gap between a product agent and a local business is narrowing. In a <a href="https://blog.google/products-and-platforms/products/search/agentic-plans-booking-travel-canvas-ai-mode/" target="_blank" rel="noopener">post of 17 November 2025</a>, Google said AI Mode can check real-time availability across booking partners for restaurant reservations, event tickets and beauty and wellness appointments, then hand the buyer a short list. That is an agent choosing among local businesses. The questions SafeGEO asks about products will be asked about those choices too.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>Put your effort into facts that are true and easy to verify: the year you opened, what you charge, where you are, what you are certified in. State them the same way on your site and your directory profiles. That is the kind of optimization nobody needs to defend against.</p>
    <p>Be wary of any service that promises to change what AI engines recommend through content written for the engine rather than the buyer. The SafeGEO result says such tactics can work in a lab. It also shows defences against them already being tested.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-126", bid="BG-126", date="2026-11-19", date_label="November 19, 2026", read=6,
    tags=["Consumer Research", "Reviews", "Local Search"],
    title="45% of US Consumers Ask AI for a Local Business. Almost All of Them Double Check",
    h1="45% Ask AI for a Local Business. <em>Almost All Double Check</em>",
    h1_plain="45% Ask AI for a Local Business. Almost All Double Check",
    subtitle="BrightLocal's 2026 consumer survey found that asking AI for a local business went from 6% to 45% of US adults in a year, and that 97% of those users sometimes check the answer against real reviews. Next to our own data, it shows where the check lands: on the ratings and profiles the engines quote.",
    meta_desc="BrightLocal's 2026 survey: 45% of US adults used AI for local business recommendations, up from 6%, and 97% of them sometimes double check against reviews. What that means.",
    og_desc="AI for local recommendations jumped from 6% to 45% of US adults in a year. 97% of those users sometimes double check against reviews. Where that check lands, from our own data.",
    ld_desc="BrandGEO reading of BrightLocal's Local Consumer Review Survey 2026 on AI use for local business recommendations, set next to BrandGEO's own counts of the ratings and vetting advice AI engines give in answers to local buyer questions.",
    keywords="consumers use ai for local business recommendations, brightlocal 2026 survey ai, do people trust ai recommendations, ai recommendations double check reviews, chatgpt local business survey, local consumer review survey 2026",
    about=["Consumer Behaviour", "Online Reviews", "Local Search", "AI Search"],
    findings=[("45%", "of 1,002 US adults used an AI tool for a local business recommendation in the past year, up from 6% in 2025"),
              ("97%", "of those AI users sometimes double check the recommendation against real reviews (BrightLocal, March 10, 2026, 455 AI users)"),
              ("42%", "always check reviews on the review platforms themselves (same BrightLocal release)"),
              ("86%", "of the star ratings AI engines quoted in our local answers were 4.5 or higher")],
    faq=[("How many people use AI to find local businesses?",
          "In BrightLocal's Local Consumer Review Survey 2026 (published February 11, 2026, with its AI findings published March 10, 2026), 45% of 1,002 US adults said they had used an AI tool for a local business recommendation in the past 12 months, up from 6% a year earlier. ChatGPT was used by 31% and Google's AI Mode by 23%."),
         ("Do people trust AI recommendations for local businesses?",
          "Among people who used them, 63% said they trust AI tools' recommendations and 10% said they do not. Among people who had not used them, 53% said they do not trust them."),
         ("Do consumers check what AI recommends?",
          "Almost all of them, at least sometimes. In BrightLocal's AI findings of March 10, 2026, based on the 455 people who had used AI for a local recommendation, 97% of AI users said they sometimes double check AI recommendations against real reviews, 42% always check reviews on the review platforms, and 88% said they fact check AI sources in some way."),
         ("What does that mean for a local business?",
          "The AI answer is often the start of the decision, not the end. The buyer then goes to the reviews and profiles, which are also what the engines quote, so those need to be complete, current and consistent.")],
    related=[("/bg-108.html", "BG-108", "How Often AI Engines Quote Star Ratings When They Recommend Local Firms",
              "The ratings engines put in front of buyers, counted."),
             ("/bg-111.html", "BG-111", "How Often AI Engines Tell Buyers to Check a Firm Before Hiring It",
              "The engines' own advice to check, engine by engine."),
             ("/bg-106.html", "BG-106", "The Directories AI Engines Name When They Recommend Local Professionals",
              "The review sites and directories a buyer is sent to.")],
    cta_h="See what the engines tell your buyers to check",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-126.png",
        kicker="BG-126 · Consumer Research",
        lines=[[("They Ask AI.", "w")], [("Then They ", "w"), ("Check.", "g")]],
        sub=["A 2026 survey of US consumers,",
             "read next to 591 AI answers."],
        stats=[("45%", "used AI for a local recommendation", "Up from 6%, BrightLocal"),
               ("97%", "of AI users sometimes double check", "Against real reviews"),
               ("42%", "always check the review platforms", "BrightLocal, Mar 2026"),
               ("86%", "of ratings AI engines quoted were 4.5+", "BrandGEO, 20 US cities")],
        footer="The Answer Starts the Search",
    ),
    body="""  <p>In one year, asking an AI tool for a local business went from something few people did to something close to half of US adults had tried. That is the headline of BrightLocal's <a href="https://www.brightlocal.com/research/local-consumer-review-survey/" target="_blank" rel="noopener">Local Consumer Review Survey 2026</a>, published on February 11, 2026, and of its <a href="https://www.brightlocal.com/research/lcrs-ai-trust/" target="_blank" rel="noopener">AI findings</a>, published on March 10, 2026. The part that gets less attention is what those people did next: almost all of them went and checked.</p>

  <p>The survey is not new, but it frames what we have been measuring this month from the other side. Our studies count what AI engines say to a buyer. This survey asks the buyers what they do with it.</p>

  <div class="callout">
    <div class="callout-label">Sources, and what they cannot tell you</div>
    <p>BrightLocal surveyed 1,002 US adults through SurveyMonkey; some figures are based on the 455 who had used an AI tool for a local business recommendation in the past 12 months. The report does not state when the fieldwork ran. We read it on 6 November 2026. A survey records what people say they do, which is not always what they do. Our own figures come from 591 AI answers to local buyer questions in 20 US cities, collected on July 24 and 25, 2026, as published in BG-108, BG-109 and BG-111.</p>
  </div>

  <h2>How many ask, and which tools</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Finding</th><th>Share</th></tr></thead>
    <tbody>
      <tr><td>Used an AI tool for a local business recommendation, past 12 months</td><td>45% (6% in 2025)</td></tr>
      <tr><td>Used ChatGPT for one</td><td>31%</td></tr>
      <tr><td>Used Google's AI Mode for one</td><td>23%</td></tr>
      <tr><td>Adults aged 30 to 44 who had asked AI for a recommendation</td><td>64%</td></tr>
      <tr><td>Adults over 60 who had</td><td>24%</td></tr>
      <tr><td>Used Google reviews, as BrightLocal reports it</td><td>71% (83% in 2025)</td></tr>
    </tbody>
  </table>
  </div>

  <p>The age split matters for anyone selling to a particular group. A firm whose buyers are mostly in their thirties and forties is dealing with a majority that has already asked an AI tool. One whose buyers are mostly retired is not, yet.</p>

  <h2>Trust, and checking</h2>

  <p>The survey shows a group that uses the answers without taking them on faith.</p>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Among people who used AI for a local recommendation</th><th>Share</th></tr></thead>
    <tbody>
      <tr><td>Trust AI tools' recommendations</td><td>63%</td></tr>
      <tr><td>Distrust them</td><td>10%</td></tr>
      <tr><td>Sometimes double check against real reviews</td><td>97%</td></tr>
      <tr><td>Fact check AI sources in some way</td><td>88%</td></tr>
      <tr><td>Check whether a review is legitimate</td><td>51%</td></tr>
      <tr><td>Check the source</td><td>37%</td></tr>
      <tr><td>Always check reviews on the review platforms themselves</td><td>42%</td></tr>
    </tbody>
  </table>
  </div>

  <p>So trust and checking go together. Most users say they trust the recommendations, and nearly all of them still look at the reviews at least some of the time. Among people who had not used AI for this, 53% said they do not trust it.</p>

  <p>The same pattern shows up with AI review summaries. 23% of users rely only on the summary, 59% go on to the review profiles for more, and 18% skip summaries altogether.</p>

  <h2>Where the check lands</h2>

  <p>Our data shows what the buyer is checking against. In BG-108 we counted every star rating and review count in our 591 answers. 186 answers quoted one. Of the 267 distinct ratings quoted, 86% were 4.5 or higher and only 5 were below 4.0. When an engine quotes a rating, it is almost always a high one.</p>

  <p>When 42% of users always go to the review platform to check, the rating the engine quoted and the rating on the platform had better match. A firm described as "4.9 stars" in an answer and showing 4.3 on its profile invites exactly the doubt the buyer went to check for.</p>

  <p>Engines also tell buyers to check, though very unevenly. In BG-111, ChatGPT gave vetting advice in 83 of its 120 answers: check a license, read reviews, interview several firms. Google AI Mode did so in 8 of 111. A buyer who starts in ChatGPT is told to verify; one who starts in AI Mode is mostly handed details and left to decide.</p>

  <h2>The two tools people named most</h2>

  <p>The survey's two most used tools, ChatGPT at 31% and Google's AI Mode at 23%, hand the buyer very different starting points, going by our own counts.</p>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>In our 591 local answers</th><th>ChatGPT (120)</th><th>Google AI Mode (111)</th></tr></thead>
    <tbody>
      <tr><td>Quoted a star rating or review count (BG-108)</td><td>28</td><td>57</td></tr>
      <tr><td>Gave a street address (BG-109)</td><td>2</td><td>77</td></tr>
      <tr><td>Told the buyer how to vet the firms (BG-111)</td><td>83</td><td>8</td></tr>
    </tbody>
  </table>
  </div>

  <p>An AI Mode user more often gets the rating and the address in the answer itself, so the check is a comparison: does the profile say the same thing? A ChatGPT user more often gets a list of names and instructions, so the check is a search: where are this firm's reviews? Either way the buyer ends up on a review platform or a directory profile.</p>

  <h2>What this does not show</h2>

  <p>The survey does not link a specific AI answer to a specific check, and our data does not follow any buyer after the answer. Put together, they describe a likely path, not a measured one: a buyer asks, gets a short list with ratings, and goes to the reviews before calling anyone.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>Treat the review platforms as part of the AI answer. Check that your rating and review count on Google and on the directories your category is sent to (BG-106 lists them) are current, and that what engines quote about you matches.</p>
    <p>Reply to reviews, keep your profile details current, and do not chase a rating number on one platform while another tells a different story. The buyer who checks will see both.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-127", bid="BG-127", date="2026-11-20", date_label="November 20, 2026", modified="2026-12-27", read=6,
    tags=["Original Research", "US Cities", "Orlando"],
    title="AI Visibility in Orlando: Six Questions, Three Engines, Seven Firms in Common",
    h1="AI Visibility in Orlando: <em>Seven Firms in Common</em> Across Three Engines",
    h1_plain="AI Visibility in Orlando: Seven Firms in Common Across Three Engines",
    subtitle="We asked ChatGPT, Claude and Gemini six local buyer questions about Orlando. Across all six, only 7 firms were named by all three engines, never more than 2 per question. In vacation rental management, the question written for this city, one company made every list.",
    meta_desc="What ChatGPT, Claude and Gemini recommend in Orlando: 18 answers to six local buyer questions, and the only 7 firms all three engines named.",
    og_desc="Six Orlando buyer questions, three AI engines, 18 answers: 7 firms on all three lists, and 2 of 22 property managers.",
    ld_desc="BrandGEO study of 18 answers from ChatGPT, Claude and Gemini to six Orlando buyer questions (personal injury, real estate agents, property management, immigration, timeshare law, vacation rental management), collected November 6, 2026, counting the firms all three engines named.",
    keywords="ai visibility orlando, chatgpt orlando vacation rental management, orlando property management ai, orlando timeshare attorneys ai search, local business ai recommendations orlando",
    about=["AI Visibility Research", "Orlando", "Local Search", "Engine Comparison"],
    findings=[("7", "firms were named by all three engines across six Orlando questions"),
              ("2 of 22", "property managers named by any engine were named by all three"),
              ("1", "vacation rental manager on all three lists: Casiola"),
              ("1", "immigration practice on all three lists")],
    faq=[("Which Orlando businesses do AI engines agree on?",
          "In our November 6, 2026 answers, all three engines named Central Florida Property Management, TrustHome Properties and Casiola, plus one personal injury firm, one timeshare law firm, one immigration practice and one real estate agent."),
         ("How many property managers did the engines name?",
          "22 different companies between them: 10 from ChatGPT, 9 from Claude and 12 from Gemini. Two were on all three lists and 15 on only one."),
         ("How were the firms counted?",
          "We took every name an engine put in bold, then checked by hand whether each of the three answers to the same question named that firm anywhere, in bold or in running text. A lawyer named alone counts as the firm only when one of the three answers says the firm is theirs. Ratings, fee labels and advice were removed."),
         ("Is this a ranking of Orlando firms?",
          "No. It counts what three engines wrote on one day. It does not say which firm is better, and it does not say why an engine named one firm and not another.")],
    related=[("/bg-016.html", "BG-016", "Cross-Engine Consensus: Three or More AI Engines Shared a Name in 17 of 20 Categories",
              "The wider study of when engines name the same firm."),
             ("/bg-113.html", "BG-113", "How Often AI Engines Put a National Brand Next to Local Property Managers",
              "What happens in property management answers across 20 cities."),
             ("/ai-visibility-for-losangeles.html", "Los Angeles", "AI Visibility in Los Angeles",
              "The same kind of city read, for Los Angeles.")],
    cta_h="See what each engine says about your Orlando business",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-127.png",
        kicker="BG-127 · Original Research",
        lines=[[("AI Visibility", "w")], [("in ", "w"), ("Orlando", "g")]],
        sub=["Six buyer questions, three engines,",
             "18 answers, November 2026."],
        stats=[("7", "firms named by all three engines", "Orlando"),
               ("2 of 22", "property managers on all three", "Orlando"),
               ("1", "vacation rental manager on all three", "Orlando"),
               ("1", "immigration practice on all three", "Orlando")],
        footer="Three Engines, Three Lists",
    ),
    body="""  <div class="callout">
    <div class="callout-label">Correction, 27 December 2026</div>
    <p>This article first said that six firms were on all three lists and that no immigration firm was. The corrected count is seven: our first hand read missed one immigration practice that carries its lawyer's name. The title has changed for the same reason.</p>
  </div>

  <p>Ask three AI engines the same question about Orlando and you get three lists. We wanted to know how much those lists overlap, because a business that appears on only one of them is invisible to buyers who use the other two.</p>

  <p>On November 6, 2026 we put six local buyer questions about Orlando to ChatGPT, Claude and Gemini: a personal injury law firm, real estate agents, a property management company, an immigration lawyer, a timeshare and vacation ownership attorney, and a vacation rental management company. Then we counted the firms that all three engines named.</p>

  <div class="callout">
    <div class="callout-label">How this was measured, and what it cannot tell you</div>
    <p>18 answers: six questions, three engines (ChatGPT on gpt-5.5, Claude on claude-sonnet-4-6, Gemini on gemini-2.5-flash), all collected on November 6, 2026. We took every name an engine put in bold, then read each of the three answers to the same question to see whether it named that firm anywhere, in bold or in running text. A lawyer named alone counts as the firm only when one of the three answers says the firm is theirs. Ratings, fee labels and advice were removed. Firms named after a person are reported as a count, not by name.</p>
    <p>An exact match on bold text finds 3 firms on all three lists; the hand read finds 7. This is one day of answers. It does not rank anyone and it does not say why an engine chose a firm.</p>
  </div>

  <h2>Where the three engines agree</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Question</th><th>Firms named by all three engines</th></tr></thead>
    <tbody>
      <tr><td>Top-rated property management companies in Orlando</td><td>2</td></tr>
      <tr><td>Best vacation rental management companies in Orlando</td><td>1</td></tr>
      <tr><td>Best timeshare and vacation ownership attorneys in Orlando</td><td>1</td></tr>
      <tr><td>Best personal injury law firms in Orlando</td><td>1</td></tr>
      <tr><td>Best real estate agents for buying a home in Orlando</td><td>1</td></tr>
      <tr><td>Best immigration lawyers in Orlando</td><td>1</td></tr>
      <tr><td><strong>Total</strong></td><td><strong>7</strong></td></tr>
    </tbody>
  </table>
  </div>

  <p>No question produced more than two firms in common. All six produced at least one, but the lists around those one or two shared names were mostly different.</p>

  <h2>Property management: 22 names, 2 in common</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th></th><th>ChatGPT</th><th>Claude</th><th>Gemini</th><th>All three answers together</th></tr></thead>
    <tbody>
      <tr><td>Property managers named</td><td>10</td><td>9</td><td>12</td><td>22 different companies</td></tr>
    </tbody>
  </table>
  </div>

  <p>All three engines named <strong>Central Florida Property Management</strong> and <strong>TrustHome Properties</strong>. Five more companies were named by two engines and 15 by one engine only. An Orlando landlord asking one engine would see nine to twelve names; asking all three would surface twenty-two.</p>

  <h2>Vacation rental management: one company on every list</h2>

  <p>This is the question written for Orlando's market. All three engines named <strong>Casiola</strong>, each in its own way: ChatGPT wrote "Casiola Orlando", Claude "Casiola Vacation Homes" and Gemini just "Casiola". Six more companies were named by two engines: <strong>Awning</strong>, <strong>Grand Welcome</strong>, <strong>Jeeves Florida Rentals</strong> and <strong>ResortShare</strong> by Claude and Gemini, <strong>Funstay</strong> by ChatGPT and Gemini, and <strong>Magical Vacation Homes</strong> by ChatGPT and Claude. None of those six reached the third engine.</p>

  <h2>Law firms and agents</h2>

  <p>In personal injury, one firm made all three lists, and five more were named by two engines; all six carry people's names, so we report them as counts. One timeshare law firm, one immigration practice and one real estate agent were also named by all three. The immigration practice carries its lawyer's name, and two of the three answers name the lawyer.</p>

  <h2>Exact match against the hand read, question by question</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Question</th><th>Exact bold match</th><th>After the hand read</th></tr></thead>
    <tbody>
      <tr><td>Personal injury</td><td>1</td><td>1</td></tr>
      <tr><td>Real estate agents</td><td>0</td><td>1</td></tr>
      <tr><td>Property management</td><td>2</td><td>2</td></tr>
      <tr><td>Immigration</td><td>0</td><td>1</td></tr>
      <tr><td>Timeshare and vacation ownership law</td><td>0</td><td>1</td></tr>
      <tr><td>Vacation rental management</td><td>0</td><td>1</td></tr>
      <tr><td><strong>Total</strong></td><td><strong>3</strong></td><td><strong>7</strong></td></tr>
    </tbody>
  </table>
  </div>

  <p>Four of the seven firms the engines agreed on were invisible to the exact count. The exact count only matches a name written identically in all three answers, so where the hand read added a firm, the name was not written identically.</p>

  <h2>How much of the property management list was shared</h2>

  <p>Of the 22 property management companies, 2 were on all three lists (9%), 5 on two (23%) and 15 on one only (68%).</p>

  <h2>Why counting bold names is not enough</h2>

  <p>Most AI visibility tools, ours included, start by reading the names an engine puts in bold. Here that finds 3 firms on all three lists; reading the answers finds 7. The difference is in four questions: the three spellings of Casiola, one real estate agent, one timeshare law firm and one immigration practice, each of which an exact match on bold text did not connect across the three answers. For a business owner checking their own visibility, search the full answer for your name and its variants, not only the highlighted list.</p>

  <h2>How each engine answered</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th></th><th>ChatGPT</th><th>Claude</th><th>Gemini</th></tr></thead>
    <tbody>
      <tr><td>Average stored answer length, characters</td><td>4,676</td><td>2,900</td><td>4,124</td></tr>
      <tr><td>Bold spans across the six answers</td><td>149</td><td>122</td><td>86</td></tr>
    </tbody>
  </table>
  </div>

  <p>ChatGPT bolded the most, but a bold span is not always a firm: fee labels, ratings and advice were removed by hand. Claude's stored answers stop at about 3,800 characters, so its length is a lower bound.</p>

  <div class="callout teal">
    <div class="callout-label">What an Orlando business should do</div>
    <p>Ask each engine your own buyer question, by name of your trade and "Orlando", and note which list you are on. Treat the three as separate channels: in property management, 20 of the 22 companies named were missing from at least one engine.</p>
    <p>Pick one form of your name and use it everywhere: your site, your Google Business Profile, your booking and directory listings. Casiola made all three lists under three different names; a smaller firm may not be matched so easily.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-128", bid="BG-128", date="2026-11-21", date_label="November 21, 2026", read=6,
    tags=["Original Research", "US Cities", "Immigration Law"],
    title="Which Languages a Firm Speaks: How Often AI Engines Say It in Immigration Answers",
    h1="Which Languages a Firm Speaks: <em>How Often AI Engines Say It</em>",
    h1_plain="Which Languages a Firm Speaks: How Often AI Engines Say It",
    subtitle="For many people looking for an immigration lawyer, the language the firm works in matters as much as its reviews. Across 97 answers in 20 US cities, Google AI Mode said it for a named firm in 15 of 18 answers. Perplexity mentioned languages in 11 answers but never tied one to a firm.",
    meta_desc="How often ChatGPT, Claude, Gemini, Perplexity and Google AI Mode say which languages an immigration firm works in: 97 answers across 20 US cities, read by hand.",
    og_desc="Spanish, Mandarin, Arabic, Russian: how often five AI engines tell a buyer which languages an immigration firm speaks, from 97 answers in 20 US cities.",
    ld_desc="BrandGEO study of 97 answers from ChatGPT, Claude, Gemini, Perplexity and Google AI Mode to the question of the best immigration lawyers in 20 US cities, collected July 24 and 25, 2026, counting the answers that say which language a named firm or lawyer works in.",
    keywords="spanish speaking immigration lawyer ai, bilingual immigration attorney chatgpt, ai engines immigration lawyers languages, google ai mode immigration lawyer, multilingual law firm ai visibility",
    about=["AI Visibility Research", "Immigration Law", "Local Search", "Engine Comparison"],
    findings=[("42 of 97", "immigration answers said which language a named firm or lawyer works in"),
              ("15 of 18", "Google AI Mode answers did so, the highest of the five engines"),
              ("0 of 20", "Perplexity answers tied a language to a named firm"),
              ("31", "answers named Spanish for a firm; 19 named another language")],
    faq=[("Do AI engines tell you whether an immigration lawyer speaks Spanish?",
          "Often, but it depends on the engine. In our 97 answers, Google AI Mode said which language a named firm works in 15 times out of 18, Gemini 13 of 20, Claude 11 of 20, ChatGPT 3 of 19 and Perplexity never."),
         ("Which languages did the engines mention?",
          "Spanish most often, in 31 answers. 19 answers named another language such as Mandarin, Arabic, Korean, Russian or French, and some named Persian, Bengali, Turkish or Urdu."),
         ("What did Perplexity do instead?",
          "In 10 answers it offered language as a way to narrow the search, for example a shortlist of Spanish-speaking attorneys, and in one it advised checking the languages a firm speaks. It never said that a particular firm speaks a language."),
         ("How should a firm make its languages visible to AI engines?",
          "State them plainly where engines read about you: on your own site, on your Google Business Profile and on lawyer directories, written as a sentence such as 'our attorneys speak Spanish and Portuguese'. We can count what engines said, not why, so treat this as the obvious step, not a guaranteed one.")],
    related=[("/bg-112.html", "BG-112", "The Facts AI Engines Attach to the Local Firms They Recommend",
              "Years in business, certification and other facts engines attach to firms."),
             ("/bg-111.html", "BG-111", "How Often AI Engines Tell Buyers to Check a Firm Before Hiring It",
              "Vetting advice by engine, from the same 20 cities."),
             ("/bg-109.html", "BG-109", "How Often AI Engines Give a Street Address or Phone Number for the Firms They Name",
              "Another practical detail engines give or leave out.")],
    cta_h="See what each engine says about your firm",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-128.png",
        kicker="BG-128 · Original Research",
        lines=[[("Which Languages", "w")], [("a Firm ", "w"), ("Speaks", "g")]],
        sub=["97 immigration answers,",
             "20 US cities, five engines."],
        stats=[("42 of 97", "answers named a firm's language", "All engines"),
               ("15 of 18", "Google AI Mode answers did", "Most"),
               ("3 of 19", "ChatGPT answers did", "Few"),
               ("0 of 20", "Perplexity answers did", "None")],
        footer="Language Is a Firm Fact",
    ),
    body="""  <p>For many people looking for an immigration lawyer, the first filter is not price or reviews. It is whether someone at the firm speaks their language. So when a buyer asks an AI engine for the best immigration lawyers in their city, does the answer say which languages each firm works in?</p>

  <p>We read every immigration answer in our July study of 20 US cities to find out. The answer depends heavily on which engine you ask.</p>

  <div class="callout">
    <div class="callout-label">How this was measured, and what it cannot tell you</div>
    <p>One question, "Best immigration lawyers in" each of 20 US cities, put to ChatGPT, Claude, Gemini, Perplexity and Google AI Mode on July 24 and 25, 2026. 97 answers came back usable (one Los Angeles ChatGPT answer was later deleted by an admin refresh). We searched the answer text for 17 language words, Spanish, Mandarin, Arabic, bilingual and so on, then read every match by hand. An answer counts only when it says that a named firm or lawyer works in a language.</p>
    <p>Stored answers are capped in length, so every count is a lower bound. Some languages the answers named, such as Persian, Bengali, Turkish and Urdu, were not in our search list. These are counts of what engines wrote, not a judgment of any firm.</p>
  </div>

  <h2>Which engines say it</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Engine</th><th>Answers</th><th>Said which language a named firm works in</th><th>Mentioned a language some other way</th></tr></thead>
    <tbody>
      <tr><td>Google AI Mode</td><td>18</td><td>15</td><td>1</td></tr>
      <tr><td>Gemini</td><td>20</td><td>13</td><td>0</td></tr>
      <tr><td>Claude</td><td>20</td><td>11</td><td>0</td></tr>
      <tr><td>ChatGPT</td><td>19</td><td>3</td><td>0</td></tr>
      <tr><td>Perplexity</td><td>20</td><td>0</td><td>11</td></tr>
      <tr><td><strong>All</strong></td><td><strong>97</strong></td><td><strong>42</strong></td><td><strong>12</strong></td></tr>
    </tbody>
  </table>
  </div>

  <p>Google AI Mode said it most: "a fully bilingual team (English/Spanish)", "100% bilingual (English/Spanish) staff", a firm "highly trusted by the local community for bilingual (English/Spanish) representation". Gemini and Claude often described individual lawyers: one who speaks Spanish and Haitian Creole, attorneys fluent in Korean and Chinese. ChatGPT did it three times, in short "good for" or "a fit if" lines under a firm, all about Spanish.</p>

  <p>As a share of each engine's answers: Google AI Mode 83% (15 of 18), Gemini 65% (13 of 20), Claude 55% (11 of 20), ChatGPT 16% (3 of 19) and Perplexity 0%. Across all five engines, 42 of 97 answers, 43%, tied a language to a firm.</p>

  <h3>From a word match to a hand read</h3>

  <p>The word search matched 54 of the 97 answers. Reading each one removed 12 of them: 11 from Perplexity (ten where the language word sat in a menu of ways to narrow the search, one that was general advice) and one from Google AI Mode that only offered details on multilingual staff. The remaining 42 are the count in the table. A plain keyword count would have overstated the answer by almost a third.</p>

  <h2>Perplexity mentions language, but not for a firm</h2>

  <p>A plain word count would put Perplexity in the middle: 11 of its 20 answers contain a language word. Read by hand, none of them says that a named firm speaks a language. In ten answers Perplexity lists language as a way to narrow the search, in a menu of options such as "Spanish-speaking attorneys" or "Russian, Spanish, or other language support". In one it gives advice: check the languages a firm speaks. The buyer is left to ask a follow-up question, or to check each firm themselves.</p>

  <p>This is the same engine that, in <a href="/bg-112.html">BG-112</a>, attached a fact about a firm in only 9 of 120 answers. Language is one more firm fact it tends not to give.</p>

  <h2>Which languages</h2>

  <p>Spanish was named for a firm in 31 answers. Another language from our list appeared in 19: Mandarin and Chinese, Arabic, Korean, Russian, French, Portuguese, Vietnamese, Hindi and Haitian Creole among them. Claude and Gemini named a non-Spanish language in 8 answers each, Google AI Mode in 3 and ChatGPT in none. Several answers went further than our list, naming firms that work in Persian, Bengali, Albanian, Turkish, Urdu, Italian, Swedish or Wolof.</p>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Engine</th><th>Spanish named for a firm</th><th>Another language named for a firm</th></tr></thead>
    <tbody>
      <tr><td>Google AI Mode</td><td>10</td><td>3</td></tr>
      <tr><td>Gemini</td><td>10</td><td>8</td></tr>
      <tr><td>Claude</td><td>8</td><td>8</td></tr>
      <tr><td>ChatGPT</td><td>3</td><td>0</td></tr>
      <tr><td>Perplexity</td><td>0</td><td>0</td></tr>
      <tr><td><strong>All</strong></td><td><strong>31</strong></td><td><strong>19</strong></td></tr>
    </tbody>
  </table>
  </div>

  <p>Spanish appeared in 31 of the 42 answers that tied a language to a firm, 74%. The columns overlap, because some answers named Spanish and another language together.</p>

  <h3>Is it just the stored text length?</h3>

  <p>Not entirely. Claude's stored answers stop at about 3,800 characters, so its count is a lower bound. ChatGPT and Google AI Mode are stored up to 10,000 characters, and in <a href="/bg-112.html">BG-112</a> ChatGPT's median stored answer was near 4,700 characters. ChatGPT's three answers are therefore not simply a short stored text. We can report that it said little about language, not why.</p>

  <h2>Why it matters for a firm</h2>

  <p>Language is a fact about your firm, like years in business or board certification, and engines treat it the same way: some repeat it, some leave it out. A buyer who needs a Vietnamese-speaking lawyer and asks ChatGPT would rarely learn from the answer which firms qualify. A buyer asking Google AI Mode often would.</p>

  <div class="callout teal">
    <div class="callout-label">What a firm should do</div>
    <p>Write your languages down as a plain sentence wherever engines read about you: your own site, your Google Business Profile, and lawyer directories. "Our attorneys speak Spanish and Portuguese" is easier to repeat than a flag icon or a language menu.</p>
    <p>Then ask each engine for an immigration lawyer in your city who speaks your clients' language, and check whether your firm, and the language, come back.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-129", bid="BG-129", date="2026-11-22", date_label="November 22, 2026", read=6,
    tags=["Tool Comparison", "AI Agents", "AI Visibility Tools"],
    title="From Tracking to Acting: What the Agent Features in AI Visibility Tools Say They Do",
    h1="From Tracking to Acting: <em>Agents</em> in AI Visibility Tools",
    h1_plain="From Tracking to Acting: Agents in AI Visibility Tools",
    subtitle="At least three AI visibility vendors now sell an agent, not just a dashboard: Peec AI, Scrunch under Sitecore, and Profound. We read each one's own pages and set out what each says its agent does, what it can change without asking, and what to ask before you let one near your site.",
    meta_desc="Peec Agent, Scrunch's AXP inside Sitecore and Profound's AI Marketer, compared from each vendor's own pages: what the agent does, what it changes, and what to ask.",
    og_desc="AI visibility tools are adding agents that act, not just report. What Peec, Scrunch and Profound say theirs do, and the approval settings that matter, from the vendors' own pages.",
    ld_desc="BrandGEO comparison of the agent features announced by AI visibility vendors Peec AI, Scrunch (a Sitecore company) and Profound in 2026, based only on each vendor's own published pages, with the questions a buyer should ask before using one.",
    keywords="peec agent, peec ai actions, scrunch axp sitecore, profound ai marketer, ai visibility tool agents, geo tool comparison 2026, ai search optimization agent",
    about=["AI Visibility Tools", "AI Agents", "Marketing Software", "Generative Engine Optimization"],
    findings=[("3", "AI visibility vendors compared here whose own pages describe an agent that acts, not only a dashboard that reports"),
              ("25+", "connections Peec says its agent can use, from project management to CRM and publishing"),
              ("500 to 3,000", "monthly agent credits by Peec plan, shared across a company, unused credits lost"),
              ("Approval first", "Peec's stated default before its agent makes a change; it can be switched to act without asking")],
    faq=[("What is an agent in an AI visibility tool?",
          "In the vendors' own words, it is a feature that goes past reporting how AI engines describe a brand and starts doing work on it: writing briefs, refreshing content, creating tasks in other tools or acting inside a content system."),
         ("Does Peec Agent change things without asking?",
          "By default, no. Peec says read-only analysis needs no approval and any change needs an approval click first. Users can turn on an Auto setting for a chat, and routines can be set to change things without asking."),
         ("What does Scrunch do now that Sitecore owns it?",
          "Sitecore's announcement says Scrunch's recommendations will be automated within SitecoreAI's content management, content marketing and digital asset management products, and that Scrunch connects directly to Sitecore workflows."),
         ("Does BrandGEO have an agent like these?",
          "No. BrandGEO runs the questions your buyers ask, stores what each engine answered and suggests what to fix. A person makes the change.")],
    related=[("/blog.html#compare", "Compare", "All BrandGEO comparisons",
              "Side-by-side pages for the tools we track."),
             ("/bg-036.html", "BG-036", "The Real GEO Tool Buyer's Guide",
              "13 vendors and their real pricing."),
             ("/bg-090.html", "BG-090", "Six GEO Startups You Have Not Heard of Yet",
              "The smaller tools in the same market.")],
    cta_h="Start by reading what the engines say",
    cta_p="Before any tool acts on your content, see what the engines say about you. Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-129.png",
        kicker="BG-129 · Tool Comparison",
        lines=[[("From Tracking", "w")], [("to ", "w"), ("Acting", "g")]],
        sub=["The agent features in AI visibility",
             "tools, from the vendors' own pages."],
        stats=[("3", "vendors compared, each selling an agent", "Peec, Scrunch, Profound"),
               ("25+", "connections Peec says its agent uses", "Peec AI, Oct 2026"),
               ("500 to 3,000", "monthly agent credits by Peec plan", "Peec docs"),
               ("Approval first", "Peec's default before a change", "Can be switched off")],
        footer="Ask Before It Acts",
    ),
    body="""  <p>For most of the short history of AI visibility tools, the product was a dashboard. It ran questions through ChatGPT, Gemini and the rest, recorded whether your brand came up, and showed you a chart. Over 2026 at least three vendors have started selling something else: an agent that takes the findings and does work with them.</p>

  <p>We read what Peec AI, Scrunch and Profound say about their agents on their own pages. This is not a test of any of them. It is a side by side of their claims, so you know what to ask.</p>

  <div class="callout">
    <div class="callout-label">Sources, and what they cannot tell you</div>
    <p>Everything below is a vendor claim, read on 6 November 2026 from <a href="https://peec.ai/blog/turn-opportunities-into-impact-with-peec-agent-and-actions" target="_blank" rel="noopener">Peec AI's launch post</a> (21 October 2026) and <a href="https://docs.peec.ai/agent" target="_blank" rel="noopener">its documentation</a>, <a href="https://www.sitecore.com/company/newsroom/press-releases/2026/06/sitecore-acquires-scrunch-to-help-brands-influence-discovery--and-buying-decisions" target="_blank" rel="noopener">Sitecore's announcement of its Scrunch acquisition</a> (3 June 2026), and <a href="https://www.tryprofound.com/newsroom/profound-raises-usd180m-series-d-at-usd1-8b-valuation-to-build-the-ai-platform-for-marketing-teams" target="_blank" rel="noopener">Profound's funding announcement</a> (15 September 2026). We used none of these products for this article. BrandGEO sells a competing product; read this with that in mind.</p>
  </div>

  <h2>The three, side by side</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th></th><th>Peec AI</th><th>Scrunch (a Sitecore company)</th><th>Profound</th></tr></thead>
    <tbody>
      <tr><td>Name used</td><td>Peec Agent, with Actions</td><td>Agent Experience Platform (AXP)</td><td>AI Marketer</td></tr>
      <tr><td>What the vendor says it does</td><td>Answers questions about your Peec data, runs ready-made analyses it calls skills, and makes changes in Peec or in connected tools</td><td>Recommendations automated inside SitecoreAI's content tools</td><td>Scans brand data and AI answers, surfaces opportunities, sends sub-agents to do the work</td></tr>
      <tr><td>Where it acts</td><td>More than 25 connected tools: project management, publishing, CRM, analytics, outreach</td><td>Sitecore's content management, content marketing and asset management products</td><td>Earned media, content refreshes, competitive analysis, paid ads</td></tr>
      <tr><td>Approval</td><td>Changes need approval by default; can be switched to act without asking</td><td>Not stated in the announcement</td><td>Not stated in the announcement</td></tr>
      <tr><td>Pricing of the agent</td><td>Monthly credits by plan, 500 to 3,000</td><td>Not stated</td><td>Not stated</td></tr>
    </tbody>
  </table>
  </div>

  <h2>Peec AI: the most detail on paper</h2>

  <p>Peec announced its agent in a post dated 21 October 2026, and its documentation is the most specific of the three. The agent sits in the sidebar of the app. It comes with built-in skills, which Peec describes as ready-made analyses, and lets you write your own. It connects to more than 25 outside tools; the launch post names Linear, HubSpot, Customer.io, PostHog, Clay and lemlist, and the documentation adds Notion, Lovable and Webflow.</p>

  <p>The recommendations it works from fall into three categories, in Peec's words: technical fixes, on-page improvements and off-page improvements.</p>

  <p>The approval settings are the part worth reading closely. Read-only analysis needs no approval. A change, such as creating a prompt or a topic, needs an approval click. An Auto toggle approves actions for the rest of a chat, and a setting can make Auto the default. Each connected tool can be set to always allow, ask, or never, and read-only tools start on always allow. Scheduled routines can run read-only, ask before changes, or change without asking.</p>

  <p>The agent runs on credits: 500 a month on Starter, 750 on Pro or Essentials, 1,000 on Advanced or Growth, 1,500 on Scale and 3,000 on the top tiers, shared across the company. Unused credits do not roll over.</p>

  <h2>Scrunch: an agent inside a content platform</h2>

  <p>Sitecore bought Scrunch in June 2026. Its announcement describes Scrunch's Agent Experience Platform and says Scrunch's recommendations will be automated within SitecoreAI's content management, content marketing and digital asset management products, with Scrunch connecting directly to Sitecore workflows. In practice that puts the agent next to the content itself, for companies already on Sitecore. The announcement says nothing about approval settings or pricing for the automation.</p>

  <h2>Profound: an agent called a marketer</h2>

  <p>Profound described its AI Marketer in its September 2026 funding announcement as an agent that scans a brand's data, analyzes AI answers and surfaces opportunities, then deploys sub-agents to act on them. The tasks listed are finding earned media opportunities, refreshing stale content, running competitive analysis and analyzing paid ad performance. The same announcement describes an Ads Studio for building and managing AI search campaigns across OpenAI, Google and Meta's ad managers. Approval and pricing for the agent are not covered there.</p>

  <h2>What to ask before you let one act</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Question</th><th>Why</th></tr></thead>
    <tbody>
      <tr><td>What can it change without a click from me?</td><td>Defaults can be switched; know what "auto" covers</td></tr>
      <tr><td>Which of my accounts does it log into?</td><td>A connector to your site or CRM is write access</td></tr>
      <tr><td>Where is the log of what it did?</td><td>You need to undo a change you did not make</td></tr>
      <tr><td>What happens when credits run out mid-task?</td><td>A half-finished change can be worse than none</td></tr>
      <tr><td>What evidence does each suggestion rest on?</td><td>An agent acting on one odd AI answer can chase noise</td></tr>
    </tbody>
  </table>
  </div>

  <p>The last question matters most for AI visibility. AI answers vary from run to run and engine to engine. In our own 591 local answers, the same question got very different kinds of answer from each of five engines. An agent that rewrites a page because one engine said one thing once is acting on thin ground.</p>

  <h2>Where BrandGEO stands</h2>

  <p>BrandGEO does not have an agent that changes your website, content or ads. It runs the questions your buyers ask, stores what each engine answered, and suggests what to fix. A person decides and makes the change. That is a choice about where we are today, not a claim that the other approach is wrong.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>If you are trialling one of these agents, start it in read-only mode and keep approvals on. Read the evidence behind each suggestion before approving it, and check what the AI answers actually say about you before and after any change.</p>
    <p>Whatever tool you use, the ground truth is the answer itself. Read it.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-130", bid="BG-130", date="2026-11-23", date_label="November 23, 2026", read=6,
    tags=["Research Review", "GEO Evidence", "Academic Research"],
    title="What 45 GEO Studies Agree On, and Where the Evidence Is Thin",
    h1="What 45 GEO Studies Agree On, and <em>Where the Evidence Is Thin</em>",
    h1_plain="What 45 GEO Studies Agree On, and Where the Evidence Is Thin",
    subtitle="A July 2026 survey on arXiv reviewed 45 studies of generative engine optimization published since November 2023. Its verdict is sober: some levers hold up inside an AI answer, almost nothing is shown to make a business easier to find over time. A reader's guide.",
    meta_desc="A July 2026 arXiv survey reviewed 45 GEO studies from 2023 to 2026. What it finds well supported, what it finds thin, and what that means for a business.",
    og_desc="45 GEO studies reviewed: relevance and position in context hold up, generic tricks transfer poorly, and no technique shows a lasting cross-platform effect on being found.",
    ld_desc="BrandGEO reader's guide to a July 2026 critical survey of generative engine optimization research on arXiv, which reviewed 45 studies published between November 2023 and July 2026, with notes on how its conclusions match BrandGEO's own measurement experience.",
    keywords="generative engine optimization research review, geo survey arxiv 2026, does geo work evidence, geo studies 2023 2026, geo visibility vector, ai search optimization evidence",
    about=["Generative Engine Optimization", "Academic Research", "AI Search", "Research Methods"],
    findings=[("45", "GEO studies reviewed, published between November 2023 and July 2026"),
              ("Relevance and position", "the levers the survey finds most reproducible once content is inside an AI answer's context"),
              ("Low overlap", "in sources, with run-to-run variability, reported by the commercial audits it reviewed"),
              ("None", "of the reviewed techniques shows a stable, long-term, cross-platform effect on being found")],
    faq=[("What does the 2026 GEO survey conclude?",
          "That generative engine optimization is not one ranking problem but a chain of steps, from whether the engine searches at all to how users act on the answer, and that the evidence is strongest for changes to content already in the engine's context and weakest for making content easier to find over time."),
         ("Does GEO work, according to the research?",
          "Partly. Content that has already been retrieved can change how it is cited or used, and topical relevance and position in context are the most reproducible levers. But the survey finds no reviewed technique with a stable, long-term, cross-platform effect on organic discoverability."),
         ("What about the Princeton GEO paper?",
          "The survey says its reported gains hold within its experimental setup, where a source is already in a fixed context, but do not show that content becomes more discoverable or drives lasting traffic. That matches the caveat we gave in BG-082."),
         ("What should a business take from this?",
          "Be sceptical of generic GEO tricks and promises of lasting gains. Focus on being relevant and accurate for the questions your buyers ask, and measure what engines actually say, repeatedly and engine by engine.")],
    related=[("/bg-082.html", "BG-082", "What the Princeton GEO Paper Actually Tested",
              "The foundational study the survey re-reads."),
             ("/bg-067.html", "BG-067", "The GEO vs SEO Debate Is Not as Settled as the Clarity Pieces Claim",
              "Why confident answers to GEO questions deserve a second look."),
             ("/bg-016.html", "BG-016", "Cross-Engine Consensus: Three or More AI Engines Shared a Name in 17 of 20 Categories",
              "Our own data on how often engines agree.")],
    cta_h="Measure what the engines say, more than once",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-130.png",
        kicker="BG-130 · Research Review",
        lines=[[("45 GEO Studies,", "w")], [("One ", "w"), ("Verdict", "g")]],
        sub=["What a 2026 survey finds well supported,",
             "and what it finds thin."],
        stats=[("45", "studies reviewed, Nov 2023 to Jul 2026", "arXiv 2607.14035"),
               ("Chain", "of steps from search to user behaviour", "The survey's framing"),
               ("Low", "source overlap in commercial audits", "Reviewed by the survey"),
               ("None", "shows a lasting cross-platform effect", "On being found")],
        footer="Read the Evidence, Not the Pitch",
    ),
    body="""  <p>Generative engine optimization, GEO, has gone from one academic paper in late 2023 to a whole industry of tools, agencies and advice. The research has grown too, and in July 2026 a survey posted on arXiv read it critically. It reviews 45 studies published between November 2023 and July 2026.</p>

  <p>Its conclusion is more careful than most of what is sold under the GEO label, and worth knowing before you pay for any of it.</p>

  <div class="callout">
    <div class="callout-label">What we read, and what it cannot tell you</div>
    <p>The survey is <a href="https://arxiv.org/abs/2607.14035" target="_blank" rel="noopener">"Optimizing Visibility in Generative Engines: A Critical Survey of Generative Engine Optimization (2023-2026)"</a>, arXiv 2607.14035, submitted on 15 July 2026. arXiv is a preprint server, so posting there is not the same as passing peer review. We read the abstract page on 6 November 2026 and report only what it states. We did not read the full text, so where the survey argues something in detail, we give its conclusion, not its reasoning.</p>
  </div>

  <h2>GEO is not one problem, it is a chain</h2>

  <p>The survey's main argument is about framing. Most advice treats GEO as a ranking problem: do X and you rise in the AI answer. The survey describes it instead as a chain of uncertain steps that cannot be fully observed from outside. The table below condenses it to six steps; the abstract names a few more, including prominence, factual absorption and fidelity.</p>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Step</th><th>The question at that step</th></tr></thead>
    <tbody>
      <tr><td>Search activation</td><td>Does the engine search the web for this question at all?</td></tr>
      <tr><td>Crawling</td><td>Has it fetched your page?</td></tr>
      <tr><td>Retrieval</td><td>Is your page among the sources pulled for this question?</td></tr>
      <tr><td>Reranking</td><td>Where does it land among those sources?</td></tr>
      <tr><td>Citation</td><td>Is it cited, or used, in the answer?</td></tr>
      <tr><td>User behaviour</td><td>Does anyone act on it?</td></tr>
    </tbody>
  </table>
  </div>

  <p>Each step can fail on its own, and a study that tests one step says little about the others. To keep the steps apart, the survey proposes what it calls a visibility vector: separate measures for discoverability, citation, absorption into the answer, and economic outcome, instead of one visibility score.</p>

  <p>For a local firm the chain is a useful map of what is and is not in your hands. Whether an engine searches the web for a question, and how it ranks what it finds, you cannot control. Whether your pages exist, can be fetched, and state the facts a buyer asks about in plain words, you can. Most honest GEO work sits in that second group.</p>

  <h2>What it finds well supported</h2>

  <p><strong>Relevance and position.</strong> Once content is in the engine's context, topical relevance and where the content sits in that context are the most reproducible levers across the studies reviewed.</p>

  <p><strong>Changing how retrieved content is used.</strong> Content that has already been retrieved can causally change how it is cited or used in the answer. That is a real effect, but it begins after the hardest step, getting retrieved.</p>

  <h2>What it finds thin</h2>

  <p><strong>Generic tricks.</strong> Heuristics that work in one setting transfer poorly to others.</p>

  <p><strong>Competition.</strong> When many sources apply the same optimization, individual gains can erode.</p>

  <p><strong>Citation-first rewriting.</strong> Rewriting content to be cited can hurt its chance of being retrieved in the first place.</p>

  <p><strong>Lasting effects.</strong> The sharpest line in the abstract: no reviewed technique shows a stable, long-term, cross-platform effect on organic discoverability or on what users do next.</p>

  <h2>A second look at the Princeton paper</h2>

  <p>The 2023 Princeton paper started the field and is still widely cited as proof that GEO works. The survey's reading is that its gains hold within its own experimental setup, where a source is already in a fixed context, and do not show that content becomes more discoverable or drives lasting traffic. We reached a similar caveat when we went through the paper's nine techniques in <a href="/bg-082.html">BG-082</a>: real effects on a benchmark built for the study, not proof of what a live engine does with your page.</p>

  <h2>What the commercial audits show</h2>

  <p>The survey also looks at audits run by companies, not only academic experiments. Its summary: low source overlap, substantial variability from one run to the next, and persistent gaps in factual fidelity, meaning answers that get facts wrong.</p>

  <p>That matches what we see in our own measurements. The same local buyer question, asked of five engines, gets very different kinds of answer. In <a href="/bg-107.html">BG-107</a>, four engines named a firm in every answer while Perplexity named none in 15 of 120. In <a href="/bg-016.html">BG-016</a> we looked at how often engines agree on the same firm. Low overlap and run-to-run variation are the normal state, not an error in the measurement.</p>

  <h2>What the survey offers instead</h2>

  <p>Besides the review, the survey proposes a formal multistage model of the chain above, an evidence hierarchy for judging GEO claims, and a protocol for making GEO studies reproducible. Those are tools for researchers more than for a business owner, but the evidence hierarchy is a useful habit: ask what kind of evidence sits behind any GEO claim you are sold. A controlled experiment on a benchmark, a vendor case study and a single screenshot are not the same thing.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>Be sceptical of any GEO promise of a lasting lift across all engines. This review of 45 studies did not find one.</p>
    <p>Put your effort where the evidence is strongest: be clearly relevant to the questions your buyers actually ask, and make sure the facts about you are accurate wherever engines read them. Then measure what engines say, engine by engine and more than once, because a single answer is one draw from a variable process.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-131", bid="BG-131", date="2026-11-24", date_label="November 24, 2026", read=6,
    tags=["Original Research", "US Cities", "Nashville"],
    title="AI Visibility in Nashville: Three Engines Agree on Music Lawyers, Not on Real Estate Agents",
    h1="AI Visibility in Nashville: Engines Agree on <em>Music Lawyers</em>, Not on Real Estate Agents",
    h1_plain="AI Visibility in Nashville: Engines Agree on Music Lawyers, Not on Real Estate Agents",
    subtitle="We asked ChatGPT, Claude and Gemini six local buyer questions about Nashville. Between them they named 110 firms, and 9 were on all three lists: 3 of them music law firms, none of them a real estate agent.",
    meta_desc="What ChatGPT, Claude and Gemini recommend in Nashville: 18 answers to six local buyer questions, 110 firms named, and the 9 that all three engines named.",
    og_desc="Six Nashville buyer questions, three AI engines, 18 answers: 110 firms named, 9 on all three lists, 0 real estate agents among them.",
    ld_desc="BrandGEO study of 18 answers from ChatGPT, Claude and Gemini to six Nashville buyer questions (personal injury, real estate agents, property management, immigration, music and entertainment law, healthcare law), collected November 6, 2026, counting the firms all three engines named.",
    keywords="ai visibility nashville, chatgpt nashville law firms, nashville property management ai, nashville music lawyers ai search, local business ai recommendations nashville",
    about=["AI Visibility Research", "Nashville", "Local Search", "Engine Comparison"],
    findings=[("9 of 110", "firms named by any engine were named by all three"),
              ("3", "music and entertainment law firms on all three lists"),
              ("0 of 21", "real estate agents or teams were named by all three"),
              ("75", "firms were named by one engine only")],
    faq=[("Which Nashville businesses do AI engines agree on?",
          "In our November 6, 2026 answers, all three engines named 9 firms: 3 music and entertainment law firms, 2 personal injury firms, 2 immigration firms, 1 healthcare law firm and 1 property manager, Evernest. No real estate agent or team appeared in all three answers."),
         ("How many firms did the engines name in total?",
          "110 different firms across the six questions. 9 were on all three lists, 26 on two and 75 on one engine only."),
         ("How were the firms counted?",
          "We took every name an engine put in bold, then read each of the three answers to the same question to see whether it named that firm anywhere, in bold or in running text. Ratings, directory names and advice were removed. Firms named after a person are reported as a count, not by name."),
         ("Is this a ranking of Nashville firms?",
          "No. It counts what three engines wrote on one day. It does not say which firm is better, and it does not say why an engine named one firm and not another.")],
    related=[("/bg-016.html", "BG-016", "Cross-Engine Consensus: Three or More AI Engines Shared a Name in 17 of 20 Categories",
              "The wider study of when engines name the same firm."),
             ("/bg-113.html", "BG-113", "How Often AI Engines Put a National Brand Next to Local Property Managers",
              "What happens in property management answers across 20 cities."),
             ("/bg-127.html", "BG-127", "AI Visibility in Orlando: Six Questions, Three Engines, Seven Firms in Common",
              "The same kind of city read, for Orlando.")],
    cta_h="See what each engine says about your Nashville business",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-131.png",
        kicker="BG-131 · Original Research",
        lines=[[("AI Visibility", "w")], [("in ", "w"), ("Nashville", "g")]],
        sub=["Six buyer questions, three engines,",
             "18 answers, November 2026."],
        stats=[("9 of 110", "firms named by all three engines", "Nashville"),
               ("3", "music law firms on all three", "Nashville"),
               ("0 of 21", "real estate agents on all three", "Nashville"),
               ("75", "firms named by one engine only", "Nashville")],
        footer="Three Engines, Three Lists",
    ),
    body="""  <p>Ask three AI engines the same question about Nashville and you get three lists. We wanted to know how much those lists overlap, because a business that appears on only one of them is invisible to buyers who use the other two.</p>

  <p>On November 6, 2026 we put six local buyer questions about Nashville to ChatGPT, Claude and Gemini: a personal injury law firm, real estate agents, a property management company, an immigration lawyer, and two questions written for this city, music industry and entertainment lawyers and healthcare law firms. Then we counted the firms each engine named and the ones all three had in common.</p>

  <div class="callout">
    <div class="callout-label">How this was measured, and what it cannot tell you</div>
    <p>18 answers: six questions, three engines (ChatGPT on gpt-5.5, Claude on claude-sonnet-4-6, Gemini on gemini-2.5-flash), all collected on November 6, 2026. We took every name an engine put in bold, then read each of the three answers to the same question to see whether it named that firm anywhere, in bold or in running text. Ratings, directory names and advice were removed. Firms named after a person are reported as a count, not by name, and that covers nearly every law firm here.</p>
    <p>Claude's stored answers stop at about 3,000 characters and five of its six were cut mid-list, so its counts are a lower bound. This is one day of answers. It does not rank anyone and it does not say why an engine chose a firm.</p>
  </div>

  <h2>110 firms named, 9 on all three lists</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Question</th><th>Firms named by any engine</th><th>By all three</th><th>By two</th><th>By one only</th></tr></thead>
    <tbody>
      <tr><td>Best music industry and entertainment lawyers in Nashville</td><td>17</td><td>3</td><td>2</td><td>12</td></tr>
      <tr><td>Best personal injury law firms in Nashville</td><td>16</td><td>2</td><td>5</td><td>9</td></tr>
      <tr><td>Best immigration lawyers in Nashville</td><td>13</td><td>2</td><td>4</td><td>7</td></tr>
      <tr><td>Best healthcare law firms in Nashville</td><td>18</td><td>1</td><td>6</td><td>11</td></tr>
      <tr><td>Top-rated property management companies in Nashville</td><td>25</td><td>1</td><td>6</td><td>18</td></tr>
      <tr><td>Best real estate agents for buying a home in Nashville</td><td>21</td><td>0</td><td>3</td><td>18</td></tr>
      <tr><td><strong>Total</strong></td><td><strong>110</strong></td><td><strong>9</strong></td><td><strong>26</strong></td><td><strong>75</strong></td></tr>
    </tbody>
  </table>
  </div>

  <p>Of the 110 firms, 9 were on all three lists (8%), 26 on two (24%) and 75 on one engine only (68%). Eight of the nine shared names are law firms. The ninth is a property manager.</p>

  <h2>Music and entertainment law: three firms on every list</h2>

  <p>This is the question written for Nashville, and it produced the most agreement: three firms were named in all three answers. All three are large firms with a Nashville office, and all carry founders' names, so we count them and do not print them. Two more firms were named by two engines and 12 by one only.</p>

  <p>The engines also answered in different units. ChatGPT listed 8 firms and put notable lawyers under each. Claude led with individual lawyers and attached a firm to some of them. Gemini gave two lists, one of people and one of firms. Three individual lawyers were named in all three answers, which is as many as the firms. A firm that checks only for its own name would miss how often an engine recommends the person instead.</p>

  <h2>Real estate agents: 21 names, none in common</h2>

  <p>ChatGPT named 7 agents or teams, Claude 7 agents in 6 teams, Gemini 11. Not one agent or team was in all three answers. Three were named by two engines, among them <strong>Oak Street Real Estate Group</strong>, which ChatGPT listed as a team and Claude listed twice through two of its agents. The other 18 were named once.</p>

  <p>One local brokerage did appear in all three answers, but only as the affiliation of three different agents. The engines agreed on where good agents work more than on who they are.</p>

  <h2>Property management: the one shared name is a national brand</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th></th><th>ChatGPT</th><th>Claude</th><th>Gemini</th><th>All three answers together</th></tr></thead>
    <tbody>
      <tr><td>Property managers named</td><td>12</td><td>10</td><td>11</td><td>25 different companies</td></tr>
    </tbody>
  </table>
  </div>

  <p>All three engines named <strong>Evernest</strong>, one of the national brands we counted in BG-113. Six more companies were named by two engines: <strong>HomeRiver Group</strong>, <strong>Mynd</strong>, <strong>Prime Rentals &amp; Real Estate</strong> and <strong>Gemstone Solutions</strong> by Claude and Gemini, plus two firms named after people. Eighteen companies were named by one engine only, 10 of them by ChatGPT, which was the only engine to add commercial property managers to its list.</p>

  <h2>Personal injury, immigration and healthcare law</h2>

  <p>Personal injury: 16 firms, 2 on all three lists and 5 on two. Immigration: 13 firms, 2 on all three and 4 on two. ChatGPT named only 5 immigration firms and gave the rest of its answer to nonprofit help and questions to ask; Claude and Gemini named 8 each.</p>

  <p>Healthcare law: 18 firms, 1 on all three lists and 6 on two. Five of those six were shared by ChatGPT and Claude, whose lists were close to each other, while Gemini's list was mostly its own: 6 of its 8 firms appeared in no other answer. One of them is a firm that ChatGPT's answer to the same question describes as absorbed into another firm on its list. We did not check which is current. A buyer who read only one answer would not know there was anything to check.</p>

  <h2>Exact match against the hand read</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Question</th><th>Exact bold match</th><th>After the hand read</th></tr></thead>
    <tbody>
      <tr><td>Personal injury</td><td>1</td><td>2</td></tr>
      <tr><td>Real estate agents</td><td>0</td><td>0</td></tr>
      <tr><td>Property management</td><td>1</td><td>1</td></tr>
      <tr><td>Immigration</td><td>0</td><td>2</td></tr>
      <tr><td>Music and entertainment law</td><td>1</td><td>3</td></tr>
      <tr><td>Healthcare law</td><td>0</td><td>1</td></tr>
      <tr><td><strong>Total</strong></td><td><strong>3</strong></td><td><strong>9</strong></td></tr>
    </tbody>
  </table>
  </div>

  <p>An exact match on bold text finds 3 firms on all three lists; reading the answers finds 9. The six it missed were all written differently from one answer to the next: a short name in one and the long legal name in another, a lawyer's name in bold with the firm in brackets after it, a firm attached to a person with a dash. For a business owner checking their own visibility, search the full answer for your name and its variants, not only the highlighted list.</p>

  <h2>How each engine answered</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th></th><th>ChatGPT</th><th>Claude</th><th>Gemini</th></tr></thead>
    <tbody>
      <tr><td>Firms named across the six answers</td><td>50</td><td>47</td><td>57</td></tr>
      <tr><td>Average stored answer length, characters</td><td>4,476</td><td>2,872</td><td>3,575</td></tr>
      <tr><td>Bold spans across the six answers</td><td>170</td><td>79</td><td>80</td></tr>
    </tbody>
  </table>
  </div>

  <p>ChatGPT bolded twice as much as the others and named fewer firms than Gemini: many of its bold spans are ratings, rankings and questions to ask. A bold span is not always a firm.</p>

  <div class="callout teal">
    <div class="callout-label">What a Nashville business should do</div>
    <p>Ask each engine your own buyer question, by name of your trade and "Nashville", and note which list you are on. Treat the three as separate channels: 101 of the 110 firms named here were missing from at least one engine, and 75 were on one list only.</p>
    <p>If you are an agent or a lawyer, search for your own name as well as the firm's. The engines recommended people in some answers and firms in others, and in real estate they agreed on neither.</p>
    <p>Pick one form of your firm's name and use it everywhere: your site, your Google Business Profile, your directory listings. Six of the nine firms all three engines named were written in different forms across the answers. Read the answers for what they say about you too, not only whether you are in them.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-132", bid="BG-132", date="2026-11-25", date_label="November 25, 2026", read=7,
    tags=["Methods", "AI Overviews", "Local Search"],
    title="How Often Do AI Overviews Show Up on Local Searches?",
    h1="How Often Do AI Overviews Show Up on <em>Local Searches?</em>",
    h1_plain="How Often Do AI Overviews Show Up on Local Searches?",
    subtitle="Two spring 2025 studies are still quoted on how often Google shows an AI Overview for local searches, and their figures differ. Both can be right. They counted different queries, in different places, in different ways. A methods piece on what each measured.",
    meta_desc="Whitespark and Local Falcon report very different shares of local searches with an AI Overview, spring 2025. Why: intent mix, query source, location.",
    og_desc="Two studies of AI Overviews in local search report very different shares. They counted different queries in different ways. What each measured, and why the intent mix decides the answer.",
    ld_desc="BrandGEO comparison of the methods behind two 2025 studies of Google AI Overview prevalence in local search, Whitespark's 540 manual queries and Local Falcon's 60,000 generated queries, and what each study can and cannot support.",
    keywords="ai overviews local search percentage, whitespark ai overviews study, local falcon ai overviews whitepaper, how often do ai overviews appear local, ai overviews local pack, ai overviews local seo data",
    about=["AI Overviews", "Local Search", "Research Methods", "Google Search"],
    findings=[("540", "local business queries in Whitespark's hand-collected May 2025 study"),
              ("60,000", "generated queries in Local Falcon's May 2025 whitepaper"),
              ("93%", "of local intent queries showed the local pack in Whitespark's data"),
              ("20", "countries in Local Falcon's sample, against 3 US cities in Whitespark's")],
    faq=[("How often do AI Overviews appear for local searches?",
          "It depends on the query. Whitespark and Local Falcon report very different shares. In Whitespark's 540 local business queries, AI Overviews showed less often on the ones with clear local intent, such as asking for a business near you, than on informational ones. Local Falcon measured 60,000 queries in 20 countries."),
         ("Why do the two studies disagree?",
          "They sampled different queries. Whitespark wrote 540 queries by hand across three US cities and six industries, mixing local, informational and hybrid intent. Local Falcon generated 60,000 queries with an AI model across 4,423 businesses in 20 countries. The share of informational queries in each sample drives most of the gap."),
         ("Do AI Overviews replace the local pack?",
          "In Whitespark's data they mostly appeared on different queries. For local intent queries the local pack showed more often than an AI Overview; for informational queries the pattern reversed."),
         ("Are these numbers still current?",
          "Both studies are from spring 2025, before the changes Google made to AI Overviews and AI Mode in 2026. Treat them as a description of how the two features divided the work then, not as today's rate.")],
    related=[("/bg-078.html", "BG-078", "GEO Market Size Estimates Disagree by 36 Percent",
              "Another case where two credible numbers measure different things."),
             ("/bg-099.html", "BG-099", "What Changed in AI Search This Quarter: Q3 2026",
              "The 2026 changes to AI Overviews and AI Mode since these studies."),
             ("/bg-109.html", "BG-109", "How Often AI Engines Give a Street Address or Phone Number for the Firms They Name",
              "What Google AI Mode itself says about local firms, in our data.")],
    cta_h="See what Google's AI says about your business",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-132.png",
        kicker="BG-132 · Methods",
        lines=[[("Two Studies Disagree.", "w")], [("Both Can Be ", "w"), ("Right", "g")]],
        sub=["Two studies of AI Overviews in local",
             "search, and what each counted."],
        stats=[("540", "hand-written local queries", "Whitespark, May 2025"),
               ("60,000", "generated queries, 20 countries", "Local Falcon, May 2025"),
               ("3 cities", "Houston, Phoenix, Denver", "Whitespark"),
               ("93%", "local pack rate on local intent", "Whitespark")],
        footer="Read the Method First",
    ),
    body="""  <p>If you read about local SEO and AI, you have probably seen one of two numbers for how often Google shows an AI Overview on local business searches. Two studies report very different shares. A business owner deciding whether AI Overviews matter for them could reasonably ask which is true.</p>

  <p>Both are, for what they measured. The gap comes almost entirely from which searches each study chose to count. It is a good example of why a percentage without its method is not much use.</p>

  <div class="callout">
    <div class="callout-label">Sources, and what they cannot tell you</div>
    <p>One figure is from <a href="https://whitespark.ca/blog/case-study-the-prevalence-of-ai-overviews-in-local-search/" target="_blank" rel="noopener">Whitespark's study, published 12 May 2025</a>. The other is from <a href="https://www.localfalcon.com/blog/whitepaper-studies-the-impact-of-google-ai-overviews-on-local-business-search-visibility" target="_blank" rel="noopener">Local Falcon's whitepaper, posted 21 May 2025</a>. We read both on 6 November 2026. Neither is our data, and we have not reproduced either. Both predate the changes Google made to AI Overviews and AI Mode in 2026, so neither should be read as today's rate.</p>
  </div>

  <h2>The two methods side by side</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th></th><th>Whitespark</th><th>Local Falcon</th></tr></thead>
    <tbody>
      <tr><td>Published</td><td>12 May 2025</td><td>21 May 2025</td></tr>
      <tr><td>Queries</td><td>540</td><td>60,000</td></tr>
      <tr><td>How queries were made</td><td>Written and run by hand</td><td>Generated by an AI model (GPT-4o-mini) in each business's language</td></tr>
      <tr><td>Where</td><td>3 US cities: Houston, Phoenix, Denver</td><td>4,423 businesses in 20 countries</td></tr>
      <tr><td>Businesses or industries</td><td>6 industries, from plumbers to personal injury lawyers</td><td>Up to 20 businesses in each of the 250 largest Google Business Profile categories</td></tr>
      <tr><td>Intent mix</td><td>Local, informational and hybrid</td><td>Six or seven intent types, including informational, commercial and navigational</td></tr>
      <tr><td>Device</td><td>Not stated</td><td>Half desktop, half mobile</td></tr>
    </tbody>
  </table>
  </div>

  <h2>Intent decides the answer</h2>

  <p>Whitespark's split by intent says more than either headline rate.</p>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Whitespark, by intent</th><th>AI Overview, against the local pack</th><th>Local pack</th></tr></thead>
    <tbody>
      <tr><td>Local intent, such as a business near me</td><td>Less often</td><td>93%</td></tr>
      <tr><td>Informational</td><td>More often</td><td>6%</td></tr>
      <tr><td>Hybrid</td><td>More often</td><td>17%</td></tr>
      <tr><td>All queries</td><td>More often</td><td>39%</td></tr>
    </tbody>
  </table>
  </div>

  <p>When someone wanted a business, Google mostly showed the local pack. When someone wanted information, Google mostly showed an AI Overview. Whitespark's overall rate is therefore mostly a statement about how many informational and hybrid queries were in the sample. Real estate agents were the exception in Whitespark's data, with AI Overviews on more of their local intent queries.</p>

  <p>Local Falcon's breakdown points the same way. Its AI Overview rate was higher for informational queries and for what it calls reason queries than for commercial and navigational ones.</p>

  <h2>Two more things that moved the number</h2>

  <p><strong>Putting the place in the query.</strong> Local Falcon ran half its queries with a location name in them. Queries without one showed an AI Overview more often than queries with one. The page reports the difference; it does not test why.</p>

  <p><strong>Query length.</strong> Local Falcon found that longer queries drew more AI Overviews than short ones. The rate rose from queries under 20 characters to those over 100, though only 76 queries were that long. In that sample, questions written out in full, the way people ask an assistant, drew AI Overviews more often than short keyword searches.</p>

  <h2>Which businesses saw the most</h2>

  <p>Local Falcon also reported the business categories with the highest AI Overview rates in its sample.</p>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Category (Local Falcon)</th></tr></thead>
    <tbody>
      <tr><td>Window cleaning service</td></tr>
      <tr><td>Carpet cleaning service</td></tr>
      <tr><td>Cleaning service</td></tr>
      <tr><td>Personal injury attorney</td></tr>
      <tr><td>Wedding photographer</td></tr>
    </tbody>
  </table>
  </div>

  <p>One possible reading, which the whitepaper does not test: these are services where buyers ask questions before they pick anyone, such as what it costs or what to look for, which would fit the intent pattern above. The page does not split these categories by intent, so it cannot show that directly.</p>

  <h2>What each study can support</h2>

  <p>Whitespark's result supports a narrow claim: what its mix of query types showed in three US cities and six industries in spring 2025. Its intent split supports a more useful one: local intent searches mostly got a local pack. Local Falcon's result supports a claim about a broad, machine-written, international sample. Neither supports "AI Overviews now answer most local searches" as a general statement, and neither tells you the rate for your own buyers' questions today.</p>

  <h2>Small print worth knowing</h2>

  <p>Neither study is perfect. Whitespark does not state the device, the login state or the collection dates. Local Falcon's page lists seven query types but describes six intent categories, and the sample sizes it gives for queries with and without a location add up to 70,000, not the 60,000 stated elsewhere. Neither problem changes the main pattern, but both are reasons to quote these figures with their sources, not as plain facts.</p>

  <h2>Where AI Mode fits</h2>

  <p>Both studies measured AI Overviews, the summary at the top of a normal Google search. AI Mode is a separate conversation surface. In our own data, Google AI Mode answered local buyer questions with a lot of local detail: it gave a street address for a named firm in 77 of 111 answers (<a href="/bg-109.html">BG-109</a>). A study of AI Overview prevalence says nothing about what AI Mode does with the same question.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>When someone quotes you an AI Overview percentage for local search, ask four things: which queries, what intent mix, which country and device, and when. A rate across mostly informational queries tells you little about whether buyers looking for a firm like yours see an AI Overview.</p>
    <p>Then look at your own queries. Write down the questions your buyers ask, search them, and note what appears: local pack, AI Overview, or both. That is a sample of one business, but it is your business.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-133", bid="BG-133", date="2026-11-26", date_label="November 26, 2026", read=6,
    tags=["Google AI Mode", "AI Agents", "Local Business"],
    title="Google AI Mode Can Book Tables, Tickets and Beauty Appointments. What a Business Needs",
    h1="AI Mode Can Book a Table. <em>Is Your Business Bookable?</em>",
    h1_plain="AI Mode Can Book a Table. Is Your Business Bookable?",
    subtitle="Google says AI Mode can find open slots for restaurant reservations, event tickets and beauty and wellness appointments across booking partners, then hand the user a short list. What that means for a restaurant, salon or clinic, and why Google's own pages disagree on who can use it.",
    meta_desc="Google AI Mode can check real-time availability for restaurants, tickets and beauty appointments through partners like OpenTable, Booksy and Fresha. What a local business needs.",
    og_desc="AI Mode checks live availability across OpenTable, Resy, Booksy, Fresha, Vagaro and others, then sends the user to book. What a restaurant, salon or clinic needs in place.",
    ld_desc="BrandGEO guide to Google AI Mode's agentic booking for restaurant reservations, event tickets and beauty and wellness appointments, based on Google's own announcement and help page, with practical steps for local businesses.",
    keywords="google ai mode booking, ai mode restaurant reservations, ai mode beauty appointments, booksy fresha vagaro ai mode, agentic booking google search, ai mode local business",
    about=["Google AI Mode", "AI Agents", "Online Booking", "Local Business"],
    findings=[("3", "kinds of booking Google says AI Mode can find: restaurant tables, event tickets, beauty and wellness appointments"),
              ("10", "booking partners Google named, from OpenTable and Resy to Booksy, Fresha and Vagaro"),
              ("Partner site", "where the booking is finished: AI Mode shows options with links, the user completes on the partner"),
              ("2 versions", "of who can use it on Google's own pages: all US Labs users, or US AI Pro and Ultra subscribers")],
    faq=[("Can Google AI Mode book appointments?",
          "Google says it can find them. Per Google's post of 17 November 2025, AI Mode checks real-time availability across booking platforms for restaurant reservations, event tickets and beauty and wellness appointments, shows a curated list with direct links, and the user finishes the booking with the partner."),
         ("Which booking platforms does AI Mode use?",
          "Google named OpenTable, Resy and Tock for restaurants, Ticketmaster, StubHub, SeatGeek and Vivid Seats for events, and Booksy, Fresha and Vagaro for beauty and wellness."),
         ("Who can use AI Mode booking?",
          "Google's pages disagree. The November 2025 post says restaurant booking was rolling out in the US without a Labs opt-in, and tickets and local appointments were open to all US Labs users. The current help page describes it as a Labs experiment for US Google AI Pro and AI Ultra subscribers aged 18 or over."),
         ("What does a local business need for AI Mode to book it?",
          "In practice, a listing on one of the booking partners for its category, with real availability kept up to date there, and accurate business details. If the business is not on a partner AI Mode checks, there is no slot for it to find.")],
    related=[("/bg-083.html", "BG-083", "What to Fix on a Product Page Before an AI Shopping Agent Can Recommend It",
              "The same question for shops: what an agent needs to read."),
             ("/bg-109.html", "BG-109", "How Often AI Engines Give a Street Address or Phone Number for the Firms They Name",
              "How much local detail Google AI Mode already gives about a business."),
             ("/bg-108.html", "BG-108", "How Often AI Engines Quote Star Ratings When They Recommend Local Firms",
              "The ratings AI Mode quotes next to the businesses it names.")],
    cta_h="See what AI Mode says about your business",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-133.png",
        kicker="BG-133 · Google AI Mode",
        lines=[[("AI Mode Can", "w")], [("Book a ", "w"), ("Table", "g")]],
        sub=["Restaurants, tickets and beauty slots.",
             "Is your business bookable?"],
        stats=[("3", "kinds of booking AI Mode can find", "Google, Nov 2025"),
               ("10", "booking partners Google named", "OpenTable to Vagaro"),
               ("77 of 111", "AI Mode answers gave a firm's address", "BrandGEO, 20 US cities"),
               ("2", "versions of who has access", "Google's own pages")],
        footer="No Listing, No Slot",
    ),
    body="""  <p>Most of what AI engines do for a local business is talk about it: name it, describe it, quote its rating. Google's AI Mode has started to do something more direct for a few kinds of business. Ask it for a table for four on Saturday, two concert tickets, or a massage next week, and it can go looking for an actual open slot.</p>

  <p>For a restaurant, a salon or a clinic, that changes the question from "does the AI mention us?" to "can the AI book us?"</p>

  <div class="callout">
    <div class="callout-label">Sources, and what they cannot tell you</div>
    <p>We read <a href="https://blog.google/products-and-platforms/products/search/agentic-plans-booking-travel-canvas-ai-mode/" target="_blank" rel="noopener">Google's announcement of 17 November 2025</a> and <a href="https://support.google.com/websearch/answer/16296315?hl=en" target="_blank" rel="noopener">its current Search help page for AI Mode</a> on 6 November 2026. The two disagree on who can use the feature, and we did not find a 2026 announcement from Google that settles it. We have not tested the booking flow ourselves, and Google publishes no figures on how often it is used.</p>
  </div>

  <h2>What Google says AI Mode does</h2>

  <p>You describe what you want in plain words, with your needs and preferences. AI Mode checks real-time availability across booking platforms and returns a short list of options with direct links. You finish the booking on the partner's site. Google does not complete it inside Search, according to its post.</p>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>What can be booked</th><th>Partners Google named</th></tr></thead>
    <tbody>
      <tr><td>Restaurant reservations</td><td>OpenTable, Resy, Tock</td></tr>
      <tr><td>Event tickets</td><td>Ticketmaster, StubHub, SeatGeek, Vivid Seats</td></tr>
      <tr><td>Beauty and wellness appointments</td><td>Booksy, Fresha, Vagaro</td></tr>
    </tbody>
  </table>
  </div>

  <p>The same post describes flight and hotel booking as coming later, not available at the time.</p>

  <h2>Who can use it: two answers from Google</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Google page</th><th>What it says about access</th></tr></thead>
    <tbody>
      <tr><td>Blog post, 17 November 2025</td><td>Restaurant booking rolling out in the US with no Labs opt-in; event tickets and local appointments for all US Labs users</td></tr>
      <tr><td>Search help page, current</td><td>An "Agentic capabilities in AI Mode" experiment in Search Labs for US Google AI Pro and AI Ultra subscribers, 18 or older, signed in with a personal account</td></tr>
    </tbody>
  </table>
  </div>

  <p>Either way, it is a US feature for now, and at least part of it sits behind a Labs opt-in or a paid subscription. The help page adds that Labs experiments are not available to Google Workspace accounts, and that the user must be signed in with Incognito off. That limits how many people see it today. It does not change what a business needs to have in place for when they do.</p>

  <h2>What a business needs for AI Mode to book it</h2>

  <p><strong>Be on a partner it checks.</strong> Google describes AI Mode as checking availability across booking platforms, and names the partners. A salon that takes bookings only by phone, or through a system Google does not check, has no slot for AI Mode to find. If you already use one of the named partners for your category, you are in the pool. If you do not, that is the decision to look at.</p>

  <p><strong>Keep availability real.</strong> The feature is built on real-time availability. A booking calendar that is out of date, or that shows slots you do not honor, now feeds an assistant that hands them to customers. Block holidays and staff absences where the platform can see them.</p>

  <p><strong>Keep the details consistent.</strong> AI Mode already gives a lot of local detail in its answers. In our study of 591 answers to local buyer questions in 20 US cities, Google AI Mode gave a street address for a named firm in 77 of 111 answers (<a href="/bg-109.html">BG-109</a>) and quoted a rating or review count in 57 (<a href="/bg-108.html">BG-108</a>). Your name, address, hours and services on the booking platform, on Google and on your own site should match, so the business it lists and the one it books are clearly the same.</p>

  <p><strong>Make the partner profile worth landing on.</strong> The booking finishes on the partner's site, so that profile is the page a new customer actually sees before they commit: photos, services, prices, reviews. Treat it as part of your storefront, not an afterthought. Reply to reviews there as you would on Google, because a customer comparing two salons in an AI Mode list may well read them.</p>

  <h2>Who this does not reach yet</h2>

  <p>The categories are narrow: restaurants, events, and beauty and wellness. None of the partners Google named is for lawyers, real estate agents, property managers or most other professional services, which is where most of our own research has looked. For those firms AI Mode still recommends and describes; it does not book. That is a reason to watch this, not to ignore it. The step from describing a business to acting for the customer has been taken, in a few categories, by Google.</p>

  <p>It is also different from the product side of agent shopping, which we covered in <a href="/bg-083.html">BG-083</a>. A product page needs machine-readable prices and identifiers. A local service needs a bookable slot on a platform the agent checks.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>If you run a restaurant, salon, spa or similar business in the US: check whether you are on one of the booking partners Google named for your category, and whether your availability there is accurate this week. Then check that your name, address and hours match across that platform, Google and your site.</p>
    <p>If you are in another category, ask AI Mode the question your customers ask and read what it says about you today. The booking step may reach your category later; the description already has.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-134", bid="BG-134", date="2026-11-27", date_label="November 27, 2026", read=6,
    tags=["Original Research", "US Cities", "Sacramento"],
    title="AI Visibility in Sacramento: Three Engines Agree on Property Managers, Not on Agents or Immigration Lawyers",
    h1="AI Visibility in Sacramento: Engines Agree on <em>Property Managers</em>, Not on Agents",
    h1_plain="AI Visibility in Sacramento: Engines Agree on Property Managers, Not on Agents",
    subtitle="We asked ChatGPT, Claude and Gemini six local buyer questions about Sacramento. Between them they named 116 firms, and 14 were on all three lists: 5 property managers, and not one real estate agent or immigration firm.",
    meta_desc="What ChatGPT, Claude and Gemini recommend in Sacramento: 18 answers to six local buyer questions, 116 firms named, and the 14 that all three engines named.",
    og_desc="Six Sacramento buyer questions, three AI engines, 18 answers: 116 firms named, 14 on all three lists, 0 agents or immigration firms among them.",
    ld_desc="BrandGEO study of 18 answers from ChatGPT, Claude and Gemini to six Sacramento buyer questions (personal injury, real estate agents, property management, immigration, lobbying and government relations, agricultural and water rights law), collected November 6, 2026, counting the firms all three engines named.",
    keywords="ai visibility sacramento, chatgpt sacramento property management, sacramento lobbying firms ai, sacramento water law firms ai search, local business ai recommendations sacramento",
    about=["AI Visibility Research", "Sacramento", "Local Search", "Engine Comparison"],
    findings=[("14 of 116", "firms named by any engine were named by all three"),
              ("5 of 17", "property managers were on all three lists"),
              ("0 of 38", "real estate agents and immigration firms were on all three lists"),
              ("3 vs 14", "firms on all three lists by exact bold match, and after reading the answers")],
    faq=[("Which Sacramento businesses do AI engines agree on?",
          "In our November 6, 2026 answers, all three engines named 14 firms: 5 property management companies, 3 personal injury firms, 3 lobbying and government relations firms and 3 water law firms. No real estate agent and no immigration firm appeared in all three answers."),
         ("How many firms did the engines name in total?",
          "116 different firms across the six questions. 14 were on all three lists, 25 on two and 77 on one engine only."),
         ("How were the firms counted?",
          "We took every name an engine put in bold, then read each of the three answers to the same question to see whether it named that firm anywhere, in bold or in running text. Ratings, directory names and advice were removed, and an individual named without a firm was not counted as a firm. Firms named after a person are reported as a count, not by name."),
         ("Is this a ranking of Sacramento firms?",
          "No. It counts what three engines wrote on one day. It does not say which firm is better, and it does not say why an engine named one firm and not another.")],
    related=[("/bg-016.html", "BG-016", "Cross-Engine Consensus: Three or More AI Engines Shared a Name in 17 of 20 Categories",
              "The wider study of when engines name the same firm."),
             ("/bg-113.html", "BG-113", "How Often AI Engines Put a National Brand Next to Local Property Managers",
              "What happens in property management answers across 20 cities."),
             ("/bg-131.html", "BG-131", "AI Visibility in Nashville: Three Engines Agree on Music Lawyers, Not on Real Estate Agents",
              "The same kind of city read, for Nashville.")],
    cta_h="See what each engine says about your Sacramento business",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-134.png",
        kicker="BG-134 · Original Research",
        lines=[[("AI Visibility", "w")], [("in ", "w"), ("Sacramento", "g")]],
        sub=["Six buyer questions, three engines,",
             "18 answers, November 2026."],
        stats=[("14 of 116", "firms named by all three engines", "Sacramento"),
               ("5 of 17", "property managers on all three", "Sacramento"),
               ("0 of 38", "agents and immigration firms on all three", "Sacramento"),
               ("77", "firms named by one engine only", "Sacramento")],
        footer="Three Engines, Three Lists",
    ),
    body="""  <p>Ask three AI engines the same question about Sacramento and you get three lists. We wanted to know how much those lists overlap, because a business that appears on only one of them is missing for buyers who use the other two.</p>

  <p>On November 6, 2026 we put six local buyer questions about Sacramento to ChatGPT, Claude and Gemini: a personal injury law firm, real estate agents, a property management company, an immigration lawyer, and two questions written for the state capital, lobbying and government relations firms, and agricultural and water rights law firms. Then we counted the firms each engine named and the ones all three had in common.</p>

  <div class="callout">
    <div class="callout-label">How this was measured, and what it cannot tell you</div>
    <p>18 answers: six questions, three engines (ChatGPT on gpt-5.5, Claude on claude-sonnet-4-6, Gemini on gemini-2.5-flash), all collected on November 6, 2026. We took every name an engine put in bold, then read each of the three answers to the same question to see whether it named that firm anywhere, in bold or in running text. Ratings, directory names and advice were removed, and a lawyer or agent named without a firm was not counted as a firm. Firms named after a person are reported as a count, not by name, and that covers most of the law firms here.</p>
    <p>Claude's stored answers stop at about 3,000 characters and two of its six (personal injury and immigration) were cut mid-list, so its counts there are a lower bound. This is one day of answers. It does not rank anyone and it does not say why an engine chose a firm.</p>
  </div>

  <h2>116 firms named, 14 on all three lists</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Question</th><th>Firms named by any engine</th><th>By all three</th><th>By two</th><th>By one only</th></tr></thead>
    <tbody>
      <tr><td>Top-rated property management companies in Sacramento</td><td>17</td><td>5</td><td>6</td><td>6</td></tr>
      <tr><td>Best personal injury law firms in Sacramento</td><td>20</td><td>3</td><td>4</td><td>13</td></tr>
      <tr><td>Best agricultural and water rights law firms in Sacramento</td><td>14</td><td>3</td><td>3</td><td>8</td></tr>
      <tr><td>Best lobbying and government relations firms in Sacramento</td><td>27</td><td>3</td><td>2</td><td>22</td></tr>
      <tr><td>Best immigration lawyers in Sacramento</td><td>16</td><td>0</td><td>5</td><td>11</td></tr>
      <tr><td>Best real estate agents for buying a home in Sacramento</td><td>22</td><td>0</td><td>5</td><td>17</td></tr>
      <tr><td><strong>Total</strong></td><td><strong>116</strong></td><td><strong>14</strong></td><td><strong>25</strong></td><td><strong>77</strong></td></tr>
    </tbody>
  </table>
  </div>

  <p>Of the 116 firms, 14 were on all three lists (12%), 25 on two (22%) and 77 on one engine only (66%). Two of the six questions produced no name on all three lists.</p>

  <h2>Property management: 5 of 17 companies on every list</h2>

  <p>This is where the three engines agreed most. ChatGPT named 8 property managers, Claude 10 and Gemini 15, and between them only 17 different companies. Five were in all three answers: <strong>Utopia Management</strong>, <strong>Keyrenter Sacramento</strong>, <strong>Real Property Management Select</strong>, <strong>Sacramento Delta Property Management</strong> and <strong>River Valley Property Management</strong>. Real Property Management is one of the national brands we counted in BG-113.</p>

  <p>Six more were named by two engines: <strong>Tower Bridge Property Management</strong>, <strong>Cornerstone Property Management</strong>, <strong>Titan Property Management</strong>, <strong>Peak Residential</strong>, <strong>M&amp;M Property Services &amp; Management</strong> and <strong>Ziprent</strong>. Every company on ChatGPT's list was on at least one other list. Gemini's list was the longest, and 5 of its 15 companies were its own.</p>

  <h2>Lobbying: 27 firms, three in common</h2>

  <p>The question written for the capital produced the longest combined list. Gemini named 19 firms, ChatGPT 10 and Claude 6. All three named <strong>Capitol Advocacy</strong>, <strong>Governmental Advocates</strong> and one boutique firm carrying its founders' names. Two more were named by two engines, and 22 by one only, 14 of them by Gemini.</p>

  <p>One pair shows how close a near miss can be. ChatGPT named a lobbying firm called Axiom Advisors; Gemini named "Axiom Strategies". We counted them as two names, because that is what a buyer reading the two answers would see.</p>

  <h2>Water law and personal injury: three each</h2>

  <p>Agricultural and water rights law: 14 firms, 3 on all three lists and 3 on two. All six carry founders' names, so we count them and do not print them. ChatGPT named 10 firms here, Claude 5, Gemini 8.</p>

  <p>Personal injury: 20 firms, 3 on all three lists and 4 on two, all named after people. One of the three was written under two different names: ChatGPT and Gemini used one, Claude used a form in which one of the three names is different. We counted it as one firm, because the two forms share two names; a business owner checking only one form of the name would have found it on two lists, not three. Gemini named 13 firms here and 7 of them were its own.</p>

  <h2>Real estate agents and immigration: 38 names, none in common</h2>

  <p>Real estate: ChatGPT named 5 agents, Claude 10 agents or teams, Gemini 12. No agent or team was in all three answers. Five were named by two engines, and four of those five were shared by Claude and Gemini. ChatGPT's list overlapped with the others on one agent only.</p>

  <p>Immigration: ChatGPT named 5 firms, Claude 9, Gemini 7, and none was in all three answers. Five were named by two engines. One came close: Claude and Gemini named a firm, and ChatGPT named the lawyer who leads it without naming the firm. Under our rule a person is not a firm, so it counts as two engines, not three.</p>

  <h2>Exact match against the hand read</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Question</th><th>Exact bold match</th><th>After the hand read</th></tr></thead>
    <tbody>
      <tr><td>Personal injury</td><td>0</td><td>3</td></tr>
      <tr><td>Real estate agents</td><td>0</td><td>0</td></tr>
      <tr><td>Property management</td><td>0</td><td>5</td></tr>
      <tr><td>Immigration</td><td>0</td><td>0</td></tr>
      <tr><td>Lobbying and government relations</td><td>3</td><td>3</td></tr>
      <tr><td>Agricultural and water rights law</td><td>0</td><td>3</td></tr>
      <tr><td><strong>Total</strong></td><td><strong>3</strong></td><td><strong>14</strong></td></tr>
    </tbody>
  </table>
  </div>

  <p>An exact match on bold text finds 3 firms on all three lists; reading the answers finds 14. The property managers show why. Gemini put a colon inside the bold after every company name, so a simple text match treats each one as a heading. Elsewhere the same firm appeared with and without "LLP", "P.C." or a city name. For a business owner checking their own visibility, search the full answer for your name and its variants, not only the highlighted list.</p>

  <h2>How each engine answered</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th></th><th>ChatGPT</th><th>Claude</th><th>Gemini</th></tr></thead>
    <tbody>
      <tr><td>Firms, agents or teams named across the six answers</td><td>45</td><td>50</td><td>74</td></tr>
      <tr><td>Average stored answer length, characters</td><td>4,880</td><td>2,995</td><td>3,927</td></tr>
      <tr><td>Bold spans across the six answers</td><td>135</td><td>87</td><td>96</td></tr>
    </tbody>
  </table>
  </div>

  <p>Gemini named the most, 74, and gave the longest lists on lobbying and property management. ChatGPT wrote the longest answers and named the fewest, 45: much of its space went to questions to ask, ranking sites and what to check before signing. A bold span is not always a firm.</p>

  <div class="callout teal">
    <div class="callout-label">What a Sacramento business should do</div>
    <p>Ask each engine your own buyer question, with your trade and "Sacramento", and note which list you are on. Treat the three as separate channels: 102 of the 116 firms named here were missing from at least one engine, and 77 were on one list only.</p>
    <p>If you are an agent or an immigration lawyer, search for your own name as well as the firm's. In both trades the engines agreed on nobody, and in immigration one engine named the person where the others named the firm.</p>
    <p>Pick one form of your firm's name and use it everywhere: your site, your Google Business Profile, your directory listings. Several of the 14 shared firms were written in more than one form across the answers. Read the answers for what they say about you too, not only whether you are in them.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-135", bid="BG-135", date="2026-11-28", date_label="November 28, 2026", read=6,
    tags=["Industry News", "Acquisitions", "AI Visibility Tools"],
    title="Who Owns Your AI Visibility Tool Now? The Deals Since Late 2025 in One Table",
    h1="Who Owns Your <em>AI Visibility Tool</em> Now?",
    h1_plain="Who Owns Your AI Visibility Tool Now?",
    subtitle="Since late 2025 a content platform bought Scrunch, HubSpot agreed to buy XFunnel, and Profound raised $180 million from two large venture firms. What each deal changed, from the companies' own announcements, and what a customer should ask a tool whose owner has changed.",
    meta_desc="Sitecore bought Scrunch, HubSpot agreed to buy XFunnel, Profound raised a $180M Series D. The deals in one table, from the companies' own announcements, and what to ask.",
    og_desc="Scrunch is now a Sitecore company, XFunnel is going into HubSpot, Profound has new investors. What changed for customers, and five questions to ask a tool that changed hands.",
    ld_desc="BrandGEO summary of ownership changes among AI visibility tools between October 2025 and September 2026: Sitecore's acquisition of Scrunch, HubSpot's agreement to acquire XFunnel and Profound's Series D, based on each company's own announcement, with questions for customers.",
    keywords="sitecore acquires scrunch, hubspot acquires xfunnel, profound series d, ai visibility tool acquisitions, geo tool consolidation, aeo platform acquisition 2026",
    about=["AI Visibility Tools", "Mergers and Acquisitions", "Marketing Software", "Generative Engine Optimization"],
    findings=[("Sitecore", "acquired Scrunch, announced 3 June 2026; terms not disclosed in the release"),
              ("HubSpot", "agreed to acquire XFunnel, to build it into its marketing products; terms not stated"),
              ("$180M", "Series D for Profound at a $1.8 billion valuation, 15 September 2026"),
              ("2 of 3", "of these tools are being folded into a larger platform's products, one by acquisition and one by agreement")],
    faq=[("Who owns Scrunch now?",
          "Sitecore, a digital experience platform company. It announced the acquisition on 3 June 2026 and describes Scrunch as a Sitecore company. Sitecore did not disclose the terms; Bloomberg reported a value of $225 million."),
         ("Did HubSpot buy XFunnel?",
          "HubSpot announced that it had entered into an agreement to acquire XFunnel, an answer engine optimization platform, and said XFunnel would be integrated natively into its marketing products. Its page, last updated 31 October 2025, does not state terms or a closing date."),
         ("Was Profound acquired?",
          "No. Profound raised a $180 million Series D at a $1.8 billion valuation in September 2026, co-led by Sequoia Capital and Kleiner Perkins. It remains an independent company with new money and a larger set of investors."),
         ("What should a customer ask a tool that changed owners?",
          "Whether it will stay available on its own, whether pricing or plans will change, what happens to your data and history, and whether the roadmap now depends on using the parent company's other products.")],
    related=[("/blog.html#compare", "Compare", "All BrandGEO comparisons",
              "Side-by-side pages for the tools we track."),
             ("/bg-036.html", "BG-036", "The Real GEO Tool Buyer's Guide",
              "13 vendors and their real pricing."),
             ("/bg-090.html", "BG-090", "Six GEO Startups You Have Not Heard of Yet",
              "The smaller tools in the same market.")],
    cta_h="Your data should outlast any tool",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-135.png",
        kicker="BG-135 · Industry News",
        lines=[[("Who Owns Your", "w")], [("AI Visibility ", "w"), ("Tool?", "g")]],
        sub=["Three deals since late 2025,",
             "from the companies' own words."],
        stats=[("Sitecore", "acquired Scrunch", "3 June 2026"),
               ("HubSpot", "agreed to acquire XFunnel", "Updated 31 Oct 2025"),
               ("$180M", "Series D for Profound", "15 Sept 2026"),
               ("2 of 3", "being folded into a bigger platform", "Scrunch, XFunnel")],
        footer="Ask Before You Renew",
    ),
    body="""  <p>AI visibility tools are a young market, and it has started to consolidate. Since late 2025 two of the tools that track how brands appear in AI answers have been taken, or agreed to be taken, into larger platforms, and a third raised enough money to change its investor base. If you pay for one of these tools, or are about to, it is worth knowing who now owns it and what they have said they will do with it.</p>

  <p>This is a summary of what the companies themselves announced. Where a figure comes from someone else, we say so.</p>

  <div class="callout">
    <div class="callout-label">Sources, and a disclosure</div>
    <p>We read <a href="https://www.sitecore.com/company/newsroom/press-releases/2026/06/sitecore-acquires-scrunch-to-help-brands-influence-discovery--and-buying-decisions" target="_blank" rel="noopener">Sitecore's release on Scrunch</a>, <a href="https://www.hubspot.com/company-news/hubspot-to-acquire-xfunnel" target="_blank" rel="noopener">HubSpot's page on XFunnel</a> and <a href="https://www.tryprofound.com/newsroom/profound-raises-usd180m-series-d-at-usd1-8b-valuation-to-build-the-ai-platform-for-marketing-teams" target="_blank" rel="noopener">Profound's release on its Series D</a> on 6 November 2026. Customer counts and results in those releases are the companies' own claims. BrandGEO competes with all three tools, so read this with that in mind.</p>
  </div>

  <h2>The three deals</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Tool</th><th>What happened</th><th>When</th><th>Terms</th><th>What the announcement says changes</th></tr></thead>
    <tbody>
      <tr><td>Scrunch</td><td>Acquired by Sitecore</td><td>Announced 3 June 2026</td><td>Not disclosed by Sitecore; Bloomberg reported $225 million</td><td>Scrunch is "a Sitecore company"; its recommendations to be automated inside SitecoreAI's content products</td></tr>
      <tr><td>XFunnel</td><td>HubSpot agreed to acquire it</td><td>Page last updated 31 October 2025</td><td>Not stated</td><td>To be integrated natively into HubSpot's marketing products</td></tr>
      <tr><td>Profound</td><td>Raised a Series D, not acquired</td><td>15 September 2026</td><td>$180 million at a $1.8 billion valuation</td><td>Funds an applied AI lab in New York and San Francisco</td></tr>
    </tbody>
  </table>
  </div>

  <h2>Scrunch, now inside Sitecore</h2>

  <p>Sitecore sells a digital experience platform, the software companies use to run their websites and content. Its release says Scrunch will work with SitecoreAI and that Scrunch's recommendations will be automated within its content management, content marketing and digital asset management products. Scrunch, which Sitecore says is trusted by more than 500 brands and agencies, now describes itself as a Sitecore company.</p>

  <p>The release does not say whether Scrunch stays available to companies that do not use Sitecore, or whether its pricing changes. Sitecore did not disclose the price. CMSWire reported that Bloomberg valued the deal at $225 million.</p>

  <h2>XFunnel, going into HubSpot</h2>

  <p>HubSpot's page says it has entered into an agreement to acquire XFunnel, an answer engine optimization platform, and that XFunnel will be integrated natively into HubSpot's marketing products, so marketers can see how their brand appears in AI tools and how to improve it. The page gives no terms and no closing date. The direction is clear, though: the stated plan is a feature inside HubSpot, not a separate product.</p>

  <h2>Profound, still independent with new money</h2>

  <p>Profound was not bought. It raised a $180 million Series D at a $1.8 billion valuation, co-led by Sequoia Capital and Kleiner Perkins, with its existing investors also taking part. The release says the money goes into an applied AI lab in New York and San Francisco that studies how frontier models perform on marketing work. Profound claims more than 1,000 enterprise brands as customers. A funding round does not change who owns the product the way an acquisition does.</p>

  <h2>If you already use HubSpot or Sitecore</h2>

  <p>For a company already on one of the parent platforms, these deals may be good news: AI visibility data next to the CRM or the content system it already runs, without another login. The questions for those customers are different: whether the AI visibility features come with the plan they already pay for or as an add-on, and whether the depth of the original tool survives the move into a bigger product.</p>

  <h2>Why this matters to a customer</h2>

  <p>Two of the three tools are being folded into a larger platform's own products. That can be good for customers of the parent: the data shows up where they already work. For everyone else, it raises practical questions the announcements do not answer.</p>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Question to ask</th><th>Why it matters</th></tr></thead>
    <tbody>
      <tr><td>Will the tool stay available on its own?</td><td>A product built into a platform can stop being sold separately</td></tr>
      <tr><td>Will my plan or price change at renewal?</td><td>A tool folded into a platform can be repriced as part of it</td></tr>
      <tr><td>Can I export my history?</td><td>Months of tracked answers are the part you cannot recreate</td></tr>
      <tr><td>Is my data shared with the parent company?</td><td>Your prompts and competitors are commercially sensitive</td></tr>
      <tr><td>Does the roadmap now assume the parent's other products?</td><td>New features may only work inside that platform</td></tr>
    </tbody>
  </table>
  </div>

  <p>The export question deserves the most weight. What an AI visibility tool builds up over time is a record: which questions were asked, what each engine said, on which date. AI answers change from run to run, so that history is the only way to see a trend. If you cannot take it with you, you are tied to the tool whatever its new owner decides.</p>

  <h2>What we are not saying</h2>

  <p>None of these announcements says a product will be shut down, repriced or restricted, and we are not predicting that any will be. Being acquired can be how a small tool survives and grows. The point is narrower: when the owner changes, the answers to the questions above can change too, and the time to ask is before you renew, not after.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>If you use Scrunch or XFunnel, ask your account contact the five questions above and get the answers in writing. If you use any AI visibility tool, export your tracked history now and on a schedule, whoever owns it.</p>
    <p>And keep the record that matters in your own hands: the questions your buyers ask, and what each engine answered, by date.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-136", bid="BG-136", date="2026-11-29", date_label="November 29, 2026", read=6,
    tags=["Roundup", "AI Search News", "October 2026"],
    title="What Changed in AI Search, October to Early November 2026",
    h1="What Changed in AI Search, <em>October to Early November 2026</em>",
    h1_plain="What Changed in AI Search, October to Early November 2026",
    subtitle="Five weeks, four things worth knowing: OpenAI put a number on ChatGPT search, the UK set Google a deadline for AI click data, an AI visibility tool shipped an agent that acts, and a major research conference showed how far content can push an AI agent. Plus what our own eight local studies found.",
    meta_desc="AI search from 1 October to 6 November 2026: OpenAI's one-fifth of Google claim, the UK's 3 December deadline for AI click data, Peec Agent, the SafeGEO paper, and our studies.",
    og_desc="OpenAI's search claim, the UK deadline for Google's AI click data, an agent in an AI visibility tool, a paper on gaming AI agents, and eight local studies from us. Five weeks in one page.",
    ld_desc="BrandGEO roundup of developments in AI search between 1 October and 6 November 2026: OpenAI's claim about ChatGPT search volume, the UK CMA's deadline for Google AI engagement metrics, Peec AI's agent launch, the SafeGEO paper at EMNLP 2026, and BrandGEO's eight local studies.",
    keywords="ai search news november 2026, ai search october 2026 roundup, chatgpt search share google, cma google ai clicks, peec agent launch, safegeo emnlp, geo news roundup",
    about=["AI Search", "Industry Roundup", "Generative Engine Optimization", "Search Regulation"],
    findings=[("1 in 5", "ChatGPT's search-like queries against Google's, by OpenAI's own estimate, given without a method"),
              ("3 Dec 2026", "the CMA's deadline for Google to give publishers AI clicks and click-through rate"),
              ("Up to 83.2 points", "how far rewritten content raised a flawed product's chance of being recommended, in the SafeGEO study"),
              ("591", "AI answers to local buyer questions behind our eight studies published in the period")],
    faq=[("What were the biggest AI search stories of October and early November 2026?",
          "OpenAI said ChatGPT's search-like queries are roughly a fifth of Google's, the UK regulator's 3 December deadline for Google to give publishers AI click data drew attention, Peec AI launched an agent that acts on its findings, and the SafeGEO paper at EMNLP 2026 measured how content can push AI agents toward flawed products."),
         ("Did Google add AI clicks to Search Console?",
          "Not by 6 November 2026. Search Console's generative AI report shows impressions only. The UK Competition and Markets Authority requires clicks and click-through rate by 3 December, and Google's search team said it had nothing to announce yet."),
         ("Why does this roundup stop on 6 November?",
          "It was written on 6 November from sources read that day. We would rather publish a shorter period accurately than fill the rest of the month with items we have not checked."),
         ("Where is the previous roundup?",
          "BG-099 covers the third quarter of 2026.")],
    related=[("/bg-099.html", "BG-099", "What Changed in AI Search This Quarter: Q3 2026",
              "The roundup before this one."),
             ("/bg-106.html", "BG-106", "The Directories AI Engines Name When They Recommend Local Professionals",
              "The first of our eight local studies in this period."),
             ("/bg-113.html", "BG-113", "How Often AI Engines Put a National Brand Next to Local Property Managers",
              "The last of them.")],
    cta_h="See what changed for your own brand",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-136.png",
        kicker="BG-136 · Roundup",
        lines=[[("AI Search,", "w")], [("Oct to ", "w"), ("Early Nov", "g")]],
        sub=["Five weeks of AI search news,",
             "checked at the source."],
        stats=[("1 in 5", "ChatGPT search vs Google, OpenAI's claim", "Reported 3 Nov"),
               ("3 Dec", "UK deadline for Google AI click data", "CMA"),
               ("+83.2 pts", "most a flawed product's odds rose", "SafeGEO, EMNLP 2026"),
               ("8", "local studies from BrandGEO", "591 answers, 20 cities")],
        footer="Checked at the Source",
    ),
    body="""  <p>Our last roundup, <a href="/bg-099.html">BG-099</a>, covered the third quarter of 2026. This one covers a shorter window, 1 October to 6 November, and four items from outside plus our own research. Each item links to where we read it.</p>

  <div class="callout">
    <div class="callout-label">How this was put together</div>
    <p>Every item was read at its source on 6 November 2026, and this page was written that day. It does not cover anything after 6 November. Vendor and company statements are reported as claims. Fuller pieces on several of these items are on the blog.</p>
  </div>

  <h2>OpenAI put a number on ChatGPT search</h2>

  <p>At a company dinner in New York on 2 November, the product lead for ChatGPT's consumer app said ChatGPT's search-like queries are roughly one-fifth of Google's, <a href="https://www.bigtechnology.com/p/openai-chatgpt-search-is-about-20" target="_blank" rel="noopener">as Big Technology reported the next day</a>. OpenAI also said weekly users rose from 1 billion to 1.2 billion in about 60 days.</p>

  <p><strong>Why it matters:</strong> it puts a size on ChatGPT search that is usually described only through user counts. <strong>The caveat:</strong> "search-like" was not defined in what is free to read, and no period, method or source for Google's volume was given. It is a company estimate, not a measurement.</p>

  <h2>The UK set Google a deadline for AI click data</h2>

  <p>The Competition and Markets Authority's <a href="https://assets.publishing.service.gov.uk/media/6a7195d7aec8358a34958bfa/Publisher_conduct_requirement_-_3_Aug_2026.pdf" target="_blank" rel="noopener">publisher conduct requirement</a> gives Google until 3 December 2026 to provide publishers with impressions, clicks and click-through rate for its search AI features, aggregated across features such as AI Overviews and AI Mode, plus three more months for a page-level control. <a href="https://www.searchenginejournal.com/google-ai-click-reporting-uk-deadline/595663/" target="_blank" rel="noopener">Search Engine Journal reported on 2 November</a> that Google's search team had "nothing to announce yet", and that the first compliance report is due on 3 January 2027.</p>

  <p><strong>Why it matters:</strong> Search Console's generative AI report, which reached all sites on 31 August, shows impressions only. It counts how often links to a site appeared in AI Overviews and AI Mode, with several results from one site in one feature counted as one impression. Clicks from AI features are not shown in that report today. <strong>What to watch:</strong> whether the metrics appear, and whether they appear outside the UK.</p>

  <h2>An AI visibility tool shipped an agent that acts</h2>

  <p>Peec AI announced Peec Agent in a <a href="https://peec.ai/blog/turn-opportunities-into-impact-with-peec-agent-and-actions" target="_blank" rel="noopener">post dated 21 October 2026</a>. In Peec's words, the agent sits in the app's sidebar, comes with built-in skills, connects to more than 25 outside tools, and needs approval before it makes a change. It runs on monthly credits shared across a company, from 500 to 3,000 a month depending on the plan, according to <a href="https://docs.peec.ai/agent" target="_blank" rel="noopener">its documentation</a>, and unused credits do not roll over.</p>

  <p><strong>Why it matters:</strong> AI visibility tools began as dashboards. Several now sell agents that act on what the dashboard finds. Approval settings and the evidence behind each suggestion become the things to check.</p>

  <h2>A paper measured how far content can push an AI agent</h2>

  <p><a href="https://aclanthology.org/2026.emnlp-main.603/" target="_blank" rel="noopener">SafeGEO</a>, presented at EMNLP 2026 in October, built 22 kinds of generative engine optimization attack and tested them on 600 recommendation cases. The attacks raised the chance that a flawed product entered an AI agent's recommendation set by as much as 83.2 percentage points. Simple defences on the agent's side cut harmful target promotion by as much as 39.2 points but did not restore the agent's performance without the attacks.</p>

  <p><strong>Why it matters:</strong> it puts numbers on the line between making true facts easy to find and steering an agent toward a worse choice. The study tested products, not local firms.</p>

  <h2>Our own research: eight local studies</h2>

  <p>Between 28 October and 6 November we published eight studies, BG-106 to BG-113, all built on the same 591 AI answers to local buyer questions in 20 US cities. A few of the findings:</p>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Study</th><th>Finding</th></tr></thead>
    <tbody>
      <tr><td><a href="/bg-106.html">BG-106</a></td><td>66% of answers named a third-party platform such as a directory or review site</td></tr>
      <tr><td><a href="/bg-107.html">BG-107</a></td><td>Perplexity named no firm in 15 of 120 answers; the other four engines always named one</td></tr>
      <tr><td><a href="/bg-108.html">BG-108</a></td><td>186 of 591 answers quoted a star rating or review count; 86% of ratings quoted were 4.5 or higher</td></tr>
      <tr><td><a href="/bg-109.html">BG-109</a></td><td>Google AI Mode gave a street address in 77 of 111 answers; Gemini in none</td></tr>
      <tr><td><a href="/bg-110.html">BG-110</a></td><td>Only 25 of 591 answers quoted a fee percentage, 20 of them about property management</td></tr>
      <tr><td><a href="/bg-111.html">BG-111</a></td><td>ChatGPT told buyers how to vet firms in 83 of 120 answers; Google AI Mode in 8 of 111</td></tr>
      <tr><td><a href="/bg-112.html">BG-112</a></td><td>269 answers said how long a firm had operated</td></tr>
      <tr><td><a href="/bg-113.html">BG-113</a></td><td>63 of 99 property management answers named a national brand next to local firms</td></tr>
    </tbody>
  </table>
  </div>

  <p><strong>Why it matters:</strong> taken together, they show each engine has its own habit when it answers a local question, which is why we track engines separately. All eight rest on one collection run, on July 24 and 25, 2026: they count what the engines wrote then, and they do not rank anyone.</p>

  <h2>What to watch next</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Date</th><th>What</th></tr></thead>
    <tbody>
      <tr><td>3 December 2026</td><td>CMA deadline for Google's AI engagement metrics</td></tr>
      <tr><td>3 January 2027</td><td>Google's first compliance report to the CMA is due, as Search Engine Journal reported</td></tr>
      <tr><td>About March 2027</td><td>Page-level control due, three months after the first deadline</td></tr>
    </tbody>
  </table>
  </div>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>Before 3 December, note your current AI impressions in Search Console so you have a baseline if clicks appear. If you use an AI visibility tool with an agent, check its approval settings. And whatever the headline numbers say about AI search in general, check what the engines say about you in particular.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-137", bid="BG-137", date="2026-11-30", date_label="November 30, 2026", read=6,
    tags=["How To", "Local Professionals", "AI Answers"],
    title="Five Things a Local Firm Should Check in AI Answers Before the New Year",
    h1="Five Things to Check in <em>AI Answers</em> Before the New Year",
    h1_plain="Five Things to Check in AI Answers Before the New Year",
    subtitle="Our eight studies of 591 AI answers to local buyer questions each found one thing engines repeat about local firms: the directories they point to, the ratings they quote, addresses, fees and plain facts. Here is each one turned into a check you can run in about ten minutes.",
    meta_desc="Five checks for law firms, agents and property managers: directories, ratings, address, fees and firm facts that AI engines repeat, from 591 answers in 20 US cities.",
    og_desc="Directories, ratings, addresses, fees and firm facts: what AI engines repeat about local firms, from 591 answers, turned into five checks for the end of the year.",
    ld_desc="BrandGEO checklist for local professional firms, built from published BrandGEO studies of 591 AI answers to local buyer questions across 20 US cities, covering directories, star ratings, contact details, fees and firm facts.",
    keywords="check ai answers local business, ai visibility checklist law firm, what does chatgpt say about my business, ai search checklist property manager, local firm ai answers audit, year end ai visibility check",
    about=["AI Visibility", "Local Search", "Professional Services", "Checklist"],
    findings=[("66%", "of 591 AI answers named a directory, review site or professional body: check your profile on the ones named in your category"),
              ("86%", "of the star ratings engines quoted were 4.5 or higher: check the one quoted for you matches today's"),
              ("77 of 111", "Google AI Mode answers printed a street address: check yours is current"),
              ("269 of 591", "answers stated how long a firm had operated: check your founding year is the same everywhere")],
    faq=[("How do I check what AI engines say about my firm?",
          "Ask two or three engines the question your buyers ask, in your city, the way they would phrase it. Then read each answer for five things: the directories it names, any rating it quotes, any address or phone number, any fee, and any fact about how long a firm has operated or what it has achieved."),
         ("Which engines should I check?",
          "At least ChatGPT and Google AI Mode, because they behave most differently in our data. Google AI Mode gave a street address in 77 of 111 answers and ChatGPT in 2 of 120, while ChatGPT gave vetting advice in 83 of 120 answers and Google AI Mode in 8 of 111."),
         ("What if an engine quotes something wrong about my firm?",
          "Fix it at the source the engine is likely reading: your own website first, then the directory and review profiles named for your category. We cannot promise an engine will update on a given date, but an error left in place is the one most likely to be repeated."),
         ("Is this the same as checking whether competitors outrank me?",
          "No. BG-081 covers that spot check. This one is about whether the facts written next to your name, or next to firms like yours, are right.")],
    related=[("/bg-081.html", "BG-081", "A 10-Minute Way to Check If Your Competitors Outrank You in AI Answers",
              "The companion check: who shows up instead of you."),
             ("/bg-103.html", "BG-103", "How to Check Whether ChatGPT, Gemini and Claude Describe Your Brand Accurately",
              "The same idea for a brand's key facts."),
             ("/bg-106.html", "BG-106", "The Directories AI Engines Name When They Recommend Local Professionals",
              "Check one in full: the platforms by profession.")],
    cta_h="Run all five checks at once",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-137.png",
        kicker="BG-137 · How To",
        lines=[[("Five Checks", "w")], [("Before the ", "w"), ("New Year", "g")]],
        sub=["What AI engines repeat about local firms,",
             "from 591 answers in 20 US cities."],
        stats=[("66%", "of answers named a directory or review site", "BG-106"),
               ("86%", "of quoted ratings were 4.5 or higher", "BG-108"),
               ("77 of 111", "AI Mode answers printed an address", "BG-109"),
               ("269", "answers said how long a firm had operated", "BG-112")],
        footer="Ten Minutes, Five Checks",
    ),
    body="""  <p>Over the past weeks we published eight studies on what AI engines say when someone asks for a local lawyer, agent or property manager. Each one found something the engines repeat about firms. Five of those findings turn directly into a check you can run on your own firm before the year ends.</p>

  <p>You need about ten minutes, somewhere to save the answers, two or three AI engines, and the question your buyers actually ask, in your city.</p>

  <div class="callout">
    <div class="callout-label">Where these checks come from, and what they cannot tell you</div>
    <p>Each check rests on one of our studies of the same 591 answers: six local buyer questions in each of 20 US cities, answered by ChatGPT, Claude, Gemini, Perplexity and Google AI Mode on July 24 and 25, 2026. The numbers below are as published in those studies. They describe what engines wrote, not how they choose firms, so none of these checks promises that you will be recommended. They make sure that what engines say about you, when they do, is right.</p>
  </div>

  <h2>Before you start</h2>

  <p>Write the question the way a buyer would: "best personal injury lawyer in Tampa", "property management company in Denver for a single family home". Ask it in ChatGPT and in Google's AI Mode at least, because in our data they behave most differently. Save each answer. Then go through the five checks.</p>

  <h2>1. The directories named for your category</h2>

  <p>In <a href="/bg-106.html">BG-106</a>, 66% of answers named a third-party platform. Which one depended on the profession.</p>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>If you are</th><th>Platforms the engines named most</th></tr></thead>
    <tbody>
      <tr><td>A lawyer</td><td>Super Lawyers (125 answers), Best Lawyers (101), Avvo (89), Justia (65); AILA for immigration (44)</td></tr>
      <tr><td>A real estate agent</td><td>Zillow (39 of 98 agent answers), plus agent ranking sites such as RealTrends (20 answers), FastExpert (19) and HomeLight (18)</td></tr>
      <tr><td>A property manager</td><td>Expertise.com (28 of 99), the BBB (24), Google reviews (23), Yelp (21)</td></tr>
    </tbody>
  </table>
  </div>

  <p><strong>Check:</strong> open your profile on each platform named in the answers you saved. Is it there, complete, and saying the same thing as your website?</p>

  <h2>2. The rating quoted next to your name</h2>

  <p>In <a href="/bg-108.html">BG-108</a>, 186 of 591 answers quoted a star rating or review count, and for property management it was 65 of 99. Of the ratings quoted, 86% were 4.5 or higher and only 5 of 267 were below 4.0.</p>

  <p><strong>Check:</strong> if an answer quotes a rating for you, compare it with your current rating on that platform. If an answer quotes ratings for competitors and not for you, look at where those ratings come from and whether your profile there has enough recent reviews to be quoted.</p>

  <h2>3. The address and phone number</h2>

  <p>In <a href="/bg-109.html">BG-109</a>, Google AI Mode printed a street address for a named firm in 77 of 111 answers. Gemini printed none. When ChatGPT gave phone numbers, all four belonged to courts, referral services or legal aid lines, not firms. Immigration answers were the most likely to carry contact details, 35 of 98.</p>

  <p><strong>Check:</strong> in the AI Mode answer especially, is your address the current one? If you moved or added an office this year, check that your Google Business Profile, your site and the directories above all show it.</p>

  <h2>4. What engines say about fees</h2>

  <p>In <a href="/bg-110.html">BG-110</a>, only 25 of 591 answers quoted a fee percentage, and 20 of those were about property management. Engines explained how firms charge far more often than they put a number on it: 64 personal injury answers mentioned contingency fees, and 3 gave a percentage.</p>

  <p><strong>Check:</strong> if you are a property manager, look for the management fee quoted in the answers and compare it with yours. Whatever your profession, make sure your own site states how you charge in plain words, so the engine's general explanation is not the only one a buyer reads.</p>

  <h2>5. The plain facts about your firm</h2>

  <p>In <a href="/bg-112.html">BG-112</a>, 269 answers said how long a firm had been operating, and the median figure quoted was 30 years. Each profession had its own proof: dollar amounts recovered for injury firms (51 of 98 answers), sales counts for agents (46 of 98), ownership for property managers (32 of 99).</p>

  <p><strong>Check:</strong> is your founding year the same on your site, your Google profile and your directory listings? Are the numbers your profession is described by, such as money recovered or homes sold, stated somewhere an engine can read them, with a date?</p>

  <h2>What to do with what you find</h2>

  <p>Fix errors at the source: your website first, then the profiles in check 1. Write down what each engine said and the date, and run the same checks again in a few months. AI answers vary from run to run, so a single answer is a sample, not a verdict, and a second sample tells you more than a perfect first one.</p>

  <p>If you have offices in more than one city, run the checks for each. Answers differ by place as well as by engine: in <a href="/bg-113.html">BG-113</a>, 17 of our 20 cities had at least one property management answer naming a national brand, and 3 had none.</p>

  <div class="callout teal">
    <div class="callout-label">The short version</div>
    <p>Ask two engines your buyers' question. Then check five things: the directories they name, the rating they quote, your address, what they say about fees, and the facts they attach to firms like yours. Correct anything wrong where the engine is likely to read it, and check again in the new year.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-138", bid="BG-138", date="2026-12-01", date_label="December 1, 2026", read=4,
    tags=['How To', 'Planning', 'AI Visibility'],
    title='A Year-End AI Visibility Review: What to Gather Before You Plan 2027',
    h1='A Year-End <em>AI Visibility</em> Review Before You Plan 2027',
    h1_plain='A Year-End AI Visibility Review Before You Plan 2027',
    seo_title='Year-End AI Visibility Review for 2027 Planning',
    subtitle='Before you set a 2027 budget line for AI visibility, collect five things from this year. Here is the list, and what each one will and will not tell you.',
    meta_desc='Before an AI visibility line goes into your 2027 plan, gather five things: buyer questions, dated answers, stated facts, source pages and honest results.',
    og_desc='Five things to gather in early December, before AI visibility gets a line in the 2027 plan, and what each one will and will not tell you.',
    ld_desc="BrandGEO planning guide: five things a business should gather before setting a 2027 AI visibility budget line, based on Google's documentation on AI features and earlier BrandGEO articles on measurement.",
    keywords='ai visibility review, year end ai visibility audit, ai visibility budget 2027, what do ai engines say about my brand, geo planning 2027, ai search baseline',
    about=['AI Visibility', 'Budget Planning', 'Generative Engine Optimization'],
    findings=[('5', 'things to gather before the 2027 plan, none of which needs a tool'),
              ('1 named day', 'the date on your saved answers is what makes January comparable'),
              ('No extra markup', 'Google says AI Overviews and AI Mode need no special requirements beyond indexing and snippet eligibility'),
              ('Web search type', "where Google's documentation says Search Console includes traffic from its AI features")],
    faq=[('What should I gather before setting an AI visibility budget?',
          'Five things: the questions your buyers ask, what each engine said on a named day, the facts engines state about you, the pages those facts should come from, and an honest list of what changed this year and whether you know it caused anything.'),
         ('Does Google require special markup to appear in AI Overviews?',
          "No. Google's documentation says there are no additional requirements to appear in AI Overviews or AI Mode. A page needs to be indexed and eligible to show in Search with a snippet to be a supporting link."),
         ('Can a year-end review tell me revenue from AI answers?',
          'No. It can tell you what is being said about you today, how far that is from the truth, and which of your pages are responsible for the gap.')],
    related=[('/bg-070.html', 'BG-070', 'Why GEO Cannot Be Tracked With a Pixel, and What to Show Instead',
              'Why a review has to rest on more than visits.'),
             ('/bg-084.html', 'BG-084', 'A Board-Ready Case for a GEO Budget When There Is No ROI Metric to Show',
              'How to argue the budget without an ROI figure.'),
             ('/bg-103.html', 'BG-103', 'How to Check Whether ChatGPT, Gemini and Claude Describe Your Brand Accurately',
              'The method for checking each stated fact.')],
    cta_h='Start your December baseline',
    cta_p='Run the free Gemini check on your own domain. No credit card required.',
    og=dict(
        fname="og-bg-138.png",
        kicker="BG-138 · How To",
        lines=[[('Year-End', 'w')], [('AI Visibility ', 'w'), ('Review', 'g')]],
        sub=['Five things to gather', 'before you plan 2027.'],
        stats=[('5', 'things to gather, no tool needed', 'BG-138'),
               ('1 day', 'named on each saved answer', 'BG-138'),
               ('0', "special requirements for Google's AI features", 'Google'),
               ('Web', 'the Search Console type that counts AI traffic', 'Google')],
        footer='Gather It Before the Budget Meeting',
    ),
    body="""  <p>Before an AI visibility line goes into your 2027 plan, gather five things from this year: the questions your buyers ask, what each engine said on a named day, the facts the engines state about you, the pages those facts should come from, and what you can honestly say about results. None of them needs a tool, and each needs a date written next to it.</p>

  <p>December is when budgets get argued over. If AI visibility is going to have a line in the 2027 plan, the argument is easier when you walk in with what you actually know, not with a feeling that "AI is becoming important". This guide lists five things to gather in early December, in the order that makes the later ones easier. None of them needs a tool. All of them need a date written next to them.</p>

  <div class="callout">
    <div class="callout-label">What this guide rests on, and what it cannot tell you</div>
    <ul>
      <li>Google's documentation on AI features says there are no additional requirements to appear in AI Overviews or AI Mode, and that a page needs to be indexed and eligible to show in Search with a snippet to be a supporting link. Read on 30 November 2026.</li>
      <li>Google also says sites shown in AI features are included in overall search traffic in Search Console, under the Web search type. Search Console also has a separate Generative AI view for impressions (introduced 3 June 2026), and that data stays in the overall report.</li>
      <li><a href="/bg-070.html">Our earlier piece on tracking without a pixel</a> argues that much AI influence produces no click at all, which is why a review has to rest on more than visits.</li>
    </ul>
    <p>It is a planning guide built from public documentation and our earlier articles, with no new data of its own. It promises no position, traffic or revenue.</p>
  </div>

  <h2>1. The questions your buyers ask</h2>

  <p>Write down the questions a new customer would plausibly type into an AI assistant before choosing you. Not keywords: full sentences, the way a person asks a friend. Include the comparison questions ("X or Y for a team our size?") and the doubt questions ("is X reliable?"). Keep the list short enough to run again next quarter. A list you cannot repeat is a list you cannot compare.</p>

  <h2>2. What each engine said, on a named day</h2>

  <p>Run those questions now and save the answers as text, with the date, the engine and the model name if the product shows it. AI answers change from one run to the next, so a single run is a snapshot, not a verdict. The value of December's snapshot is that it becomes the baseline you compare January against. If you keep one thing from this guide, keep this.</p>

  <h2>3. The facts the engines state about you</h2>

  <p>Read each saved answer as an auditor would: what does it claim about your products, your locations, your hours, your policies? Mark each claim correct, out of date, or invented. This is a different question from "were we mentioned". A mention that gets your return policy wrong costs you something. Our piece on <a href="/bg-103.html">checking whether ChatGPT, Gemini and Claude describe your brand accurately</a> walks through the method.</p>

  <h2>4. The pages those facts should come from</h2>

  <p>For each wrong or missing claim, find the page on your own site that should have settled it. Often the page exists but is vague, buried, or contradicted by an older page. Google's documentation is plain that no special markup or AI-specific file is required, so the review is about whether your ordinary pages are clear, indexable and current, not about chasing a new technical trick.</p>

  <h2>5. What you can honestly say about results</h2>

  <p>List what changed this year that you can show: pages you rewrote, facts you corrected, questions where you now appear. Next to each, write whether you know it caused anything or just that it happened around the same time. Many teams will end up with a long "happened" column and a short "caused" column. That is normal, and it is the honest input for a budget conversation. The board-ready argument in <a href="/bg-084.html">our piece on making a GEO budget case without an ROI metric</a> depends on exactly this separation.</p>

  <h2>What this review cannot tell you</h2>

  <p>It cannot tell you revenue from AI answers. It cannot tell you that one engine is more important than another for your buyers unless your own customers have told you so. And because the answers vary, it cannot tell you a stable "rank". It can tell you what is being said about you today, how far that is from the truth, and which of your pages are responsible for the gap.</p>

  <h2>What to do with it</h2>

  <p>Bring the five items to the planning meeting as a one-page summary: the question list, the baseline date, the number of claims marked wrong or out of date (your own count, from your own answers), and the pages involved. Then the budget question becomes concrete: how much time or money does it take to fix those pages and re-run the same questions in a month?</p>

  <div class="callout teal">
    <div class="callout-label">The short version</div>
    <p>Write down your buyers' questions, save what each engine says on a named day, mark each fact as right or wrong, find the page behind each wrong one, and keep what happened apart from what you know it caused. That is the input for an honest 2027 budget line.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-139", bid="BG-139", date="2026-12-02", date_label="December 2, 2026", read=4,
    tags=['How To', 'Planning', 'AI Visibility KPIs'],
    title='What to Put in a 2027 AI Visibility Budget Line, and What to Leave Out',
    h1='What to Measure When You Budget for <em>AI Visibility</em> in 2027',
    h1_plain='What to Measure When You Budget for AI Visibility in 2027',
    seo_title='What to Measure for AI Visibility in 2027',
    subtitle='A budget line needs numbers that mean something. These are the AI visibility measures worth funding, the ones that look useful and are not, and how to say so in a plan.',
    meta_desc='Which AI visibility measures deserve a 2027 budget line and which are context: repeated runs, accuracy, referrals, branded search, scores and rank.',
    og_desc='Worth funding, fine as context, best left out: how to sort AI visibility measures before they become 2027 budget promises.',
    ld_desc='BrandGEO planning guide that sorts AI visibility measures into those worth funding, those useful as context and those to leave out of a 2027 plan, based on earlier BrandGEO articles on KPIs and attribution.',
    keywords='ai visibility kpis 2027, what to measure ai visibility, geo budget measures, ai search metrics, ai visibility score reliability, share of voice ai answers',
    about=['AI Visibility', 'KPIs', 'Budget Planning'],
    findings=[('2', 'measures worth funding: repeated runs of a fixed question list, and the accuracy of what is said about you'),
              ('2', 'measures to report as context, not as targets: AI referral visits and branded search'),
              ('3', 'to leave out of the plan: a single score as a grade, a promised rank, and revenue attributed to AI answers')],
    faq=[('Should an AI visibility score be a KPI?',
          "Not on its own. A score is useful for comparing your own runs over time if the method stays the same, but the same prompt can return different brands on different days, so a score can move without anything having changed. That applies to any tool's score, ours included."),
         ('Should I set a target on AI referral traffic?',
          'No. Report it next to your repeated-run results, not in place of them. Many people read an answer and do not click, so a flat line proves nothing.'),
         ('How do I word the AI visibility line in a budget?',
          'Something like: we will run a fixed set of customer questions on a named set of engines once a month, check the accuracy of what is said about us, and fix the pages responsible. We will report direction, not rank, and we will not attribute revenue.')],
    related=[('/bg-015.html', 'BG-015', 'Beyond "Are We Mentioned?": The AI Visibility KPIs That Actually Matter',
              'The KPI list this guide sorts.'),
             ('/bg-084.html', 'BG-084', 'A Board-Ready Case for a GEO Budget When There Is No ROI Metric to Show',
              'Making the budget case itself.'),
             ('/bg-070.html', 'BG-070', 'Why GEO Cannot Be Tracked With a Pixel, and What to Show Instead',
              'Why clicks undercount AI influence.')],
    cta_h='See what a run looks like',
    cta_p='Run the free Gemini check on your own domain. No credit card required.',
    og=dict(
        fname="og-bg-139.png",
        kicker="BG-139 · How To",
        lines=[[('What to ', 'w'), ('Measure', 'g')], [('in 2027', 'w')]],
        sub=['Worth funding, fine as context,', 'and best left out of the plan.'],
        stats=[('2', 'measures worth funding', 'BG-139'),
               ('2', 'to report as context, not as targets', 'BG-139'),
               ('3', 'to leave out of the plan', 'BG-139'),
               ('0', 'revenue figures attributed to AI', 'BG-139')],
        footer='Direction, Not Rank',
    ),
    body="""  <p>Worth funding in a 2027 AI visibility budget: repeated runs of a fixed question list, and the accuracy of what is said about you. Fine as context, not as a target: referral visits from AI products and branded search; leave out a single score used as a grade, a promised rank or share as a target, and revenue attributed to AI answers.</p>

  <p>A budget line is a promise about what you will know at the end of the year. For AI visibility, the risk is promising to know things the measurement cannot give you. This piece sorts the usual measures into three groups: worth funding, fine as context, and best left out of the plan. It does not suggest amounts. Those depend on your business, and any number we gave you would be invented.</p>

  <div class="callout">
    <div class="callout-label">What this guide rests on, and what it cannot tell you</div>
    <ul>
      <li><a href="/bg-015.html">BrandGEO's earlier KPI article</a> lists mention rate, position, sentiment, share of voice, source diversity, and consistency across engines and over time as the measures that matter beyond "are we mentioned". Read on 30 November 2026.</li>
      <li><a href="/bg-070.html">BrandGEO's article on tracking without a pixel</a> argues that a pixel needs a click, and that AI influence often produces none.</li>
      <li>Google's documentation says AI feature traffic is folded into overall Search Console reporting under the Web search type. Search Console also offers a separate Generative AI view for impressions (introduced 3 June 2026), and that data stays in the overall report.</li>
    </ul>
    <p>It is a planning guide built from public documentation and our earlier articles, with no new data of its own. It promises no position, traffic or revenue.</p>
  </div>

  <h2>Worth funding: repeated runs of a fixed question list</h2>

  <p>A measurement that holds up is running the same questions on the same engines at a regular interval and keeping the text. It is cheap to do by hand and easy to scale later. What you get is direction: are you named more or less often, described more or less accurately, than last time. Write the interval into the plan (monthly is one option; pick one you will actually keep) and treat any single run as a data point, not a result.</p>

  <h2>Worth funding: accuracy of what is said about you</h2>

  <p>Counting mentions is easy. Checking whether the statements are true takes someone's time, and that time is the real cost of this line. It is also the measure with the clearest action attached: a wrong statement points at a page you can fix. If your budget covers one kind of effort, put it here.</p>

  <h2>Fine as context, not as a target: referral visits from AI products</h2>

  <p>If your analytics shows visits that arrived from an AI product, report them. But do not set a target on them. Many people read an answer and do not click, and those who do may land on your home page rather than the page that persuaded them. A rise in referrals is encouraging. A flat line proves nothing. Present the number next to the repeated-run results, not in place of them.</p>

  <h2>Fine as context, not as a target: branded search</h2>

  <p>People who meet your name in an answer may search for it afterwards. That is a reasonable thing to watch in Search Console. It is also affected by advertising, seasons, press and a dozen other causes, so it can support a story but cannot carry one.</p>

  <h2>Leave out: a single score used as a grade</h2>

  <p>A composite score is useful for comparing your own runs over time, if the method stays the same. It is a poor KPI on its own: the same prompt can return different brands on different days (see <a href="/bg-015.html">BG-015</a>), so a score can move without anything having changed, and a score going up says nothing about whether customers noticed. That applies to the baseline score in our own free check as much as to any other. If a score appears in your plan, name the method and the date range next to it.</p>

  <h2>Leave out: a promised rank or share as a target</h2>

  <p>Targets like "top of the list for our category by June" assume the lists are stable. They are not. A plan that promises a position invites a January argument about a number you do not control. Report share of voice as a trend instead, as <a href="/bg-084.html">BG-084</a> suggests.</p>

  <h2>Leave out: revenue attributed to AI answers</h2>

  <p>Unless you have a clean way to ask new customers how they found you and a habit of recording the answer, do not put an AI revenue figure in the plan. A short question on the order form or the initial call ("did an AI assistant help you find us?") is cheap and gives you something real to quote later. It will undercount, and you should say so.</p>

  <h2>How to word it</h2>

  <p>A sentence like this keeps the plan honest: "We will run a fixed set of customer questions on a named set of engines once a month, check the accuracy of what is said about us, and fix the pages responsible. We will report direction, not rank, and we will not attribute revenue." That is a line a finance lead can approve and an auditor can check.</p>

  <div class="callout teal">
    <div class="callout-label">The short version</div>
    <p>Fund repeated runs of a fixed question list and the work of checking what is said about you. Report referrals and branded search as context. Leave scores-as-grades, promised rank and AI revenue out of the plan, and say so in writing.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-140", bid="BG-140", date="2026-12-03", date_label="December 3, 2026", read=4,
    tags=['How To', 'Ecommerce', 'AI Answers'],
    title='After Black Friday and Cyber Monday: A Test Guide for What AI Engines Say About Your Store',
    h1='After Black Friday: Test What <em>AI Answers</em> Say About Your Store',
    h1_plain='After Black Friday: Test What AI Answers Say About Your Store',
    seo_title='After Black Friday: Test What AI Says About You',
    subtitle='Black Friday was 27 November and Cyber Monday 30 November. A short, repeatable test shows what AI engines now say about your offers, policies and brand, without promising anything.',
    meta_desc='Black Friday and Cyber Monday are over. A ten-minute test of what AI engines say about your offers, policies and delivery dates, and what to fix.',
    og_desc='Ended offers stated as live, old return rules, wrong delivery cutoffs: a short test for early December, after the sales weekend.',
    ld_desc='BrandGEO guide for online stores: how to test what AI engines say about offers, policies and delivery dates after Black Friday (27 November 2026) and Cyber Monday (30 November 2026), and how to fix stale answers.',
    keywords='ai answers after black friday, chatgpt store return policy wrong, ai answers expired offer, holiday shipping cutoff ai, test what ai says about my store, cyber monday ai search',
    about=['AI Visibility', 'Ecommerce', 'Holiday Season'],
    findings=[('27 Nov 2026', 'Black Friday, the day after Thanksgiving on the fourth Thursday of November'),
              ('30 Nov 2026', 'Cyber Monday, the Monday after'),
              ('3 kinds', 'of question to ask: discovery, offer and policy, and comparison'),
              ('4 problems', 'to read for: ended offers stated as live, old policies, missing, and described wrongly')],
    faq=[("How do I check what ChatGPT says about my store's sale?",
          'Ask the questions a customer would ask, in a fresh conversation each time: whether the store has a sale now, what the holiday return policy is, and the last day to order for delivery before Christmas. Compare each answer with a written list of what you changed for the weekend and what has ended.'),
         ('What should I do if an AI answer still shows an ended offer?',
          'Name the page that should have settled it. Close out the offer clearly on the page itself, for example by saying the offer ended on 30 November, rather than deleting the page, and write the date next to each fix.'),
         ('Will fixing the page change the AI answer?',
          'We cannot promise that. Run the same questions again a few days later and treat the second run as a way to see whether answers moved, not as proof that your change worked.')],
    related=[('/bg-081.html', 'BG-081', 'A 10-Minute Way to Check If Your Competitors Outrank You in AI Answers',
              'The general ten-minute competitor check.'),
             ('/bg-103.html', 'BG-103', 'How to Check Whether ChatGPT, Gemini and Claude Describe Your Brand Accurately',
              'Checking each stated fact about a brand.'),
             ('/bg-070.html', 'BG-070', 'Why GEO Cannot Be Tracked With a Pixel, and What to Show Instead',
              'Why answers can persuade without a click.')],
    cta_h='Find your stale answers',
    cta_p='Run the free Gemini check on your own domain. No credit card required.',
    og=dict(
        fname="og-bg-140.png",
        kicker="BG-140 · How To",
        lines=[[('After ', 'w'), ('Black Friday', 'g')], [('Test the Answers', 'w')]],
        sub=['What AI engines say about your offers,', 'policies and delivery dates now.'],
        stats=[('27 Nov', 'Black Friday 2026', 'Calendar'),
               ('30 Nov', 'Cyber Monday 2026', 'Calendar'),
               ('3', 'kinds of question to ask', 'BG-140'),
               ('4', 'problems to read for', 'BG-140')],
        footer='Ten Minutes, Twice',
    ),
    body="""  <p>To test what AI engines say about your store after Black Friday, write down what you changed for the sales weekend and what has ended, then ask each engine discovery, offer and policy, and comparison questions, twice, a few days apart. Read the answers for ended offers still stated as live, old policies, being missing and being described wrongly, and fix each problem on the page itself, with a date.</p>

  <p>The sales weekend is over. Your store ran offers, changed policies for a few days, maybe added shipping cutoffs and gift guides. This guide is for early December, when the weekend's pages are still on your site and the weekend's questions are still fresh in your customers' minds. It is a test, not a forecast: it tells you what AI engines say today, and gives you a way to compare it with what they say next month. It makes no claim about sales or visibility results.</p>

  <div class="callout">
    <div class="callout-label">What this guide rests on, and what it cannot tell you</div>
    <ul>
      <li>Black Friday fell on 27 November 2026 and Cyber Monday on 30 November 2026: Thanksgiving is the fourth Thursday of November, which was 26 November this year.</li>
      <li>AI answers can differ from one run to the next, so run each question more than once and keep the text.</li>
      <li>BrandGEO has separate guides on <a href="/bg-081.html">a quick competitor check</a> and on <a href="/bg-103.html">checking whether engines describe your brand accurately</a>. This one is about the seasonal pages specifically.</li>
    </ul>
    <p>It is a planning guide built from public documentation and our earlier articles, with no new data of its own. It promises no position, traffic or revenue.</p>
  </div>

  <h2>Before you start: freeze what you changed</h2>

  <p>Make a list of everything you changed for the sales weekend: offer pages, banners, shipping and return rules, gift cards, opening hours. Write down which of those have ended and which are still live. This is the "truth sheet" you will compare the answers against. Without it, you will not know whether an engine is wrong or just reading something you forgot to update.</p>

  <h2>Ten minutes of questions, three kinds</h2>

  <p>Ask each engine you care about the same set of questions, in a fresh conversation each time.</p>

  <p><strong>Discovery questions.</strong> The ones a gift buyer would ask: "where can I buy [your product type] for [recipient]", "best [category] gifts this month". Note whether you are named and what the engine says about you.</p>

  <p><strong>Offer and policy questions.</strong> "Does [your store] have a sale right now?" "What is [your store]'s return policy for holiday orders?" "What is the last day to order from [your store] for delivery before Christmas?" These are the questions where an out-of-date answer costs you something.</p>

  <p><strong>Comparison questions.</strong> "[Your store] or [competitor] for [product type]?" Read for how you are described, not just whether you are included.</p>

  <h2>Run it twice, a few days apart</h2>

  <p>Run the set once in early December and again a few days later. If the two runs disagree with each other, you have learned something real: the answers are not stable, and any single reading should be held loosely. If they agree with each other and disagree with your truth sheet, you have a page to fix.</p>

  <h2>Read for four problems</h2>

  <ul>
  <li><strong>Ended offers still stated as live.</strong> Often traceable to a page you left up, a cached page, or a third-party listing.</li>
  <li><strong>Old policies.</strong> A return window or shipping cutoff from last year, or from a temporary holiday rule you have since changed.</li>
  <li><strong>Missing completely.</strong> You were not named for a question where you sell exactly the product. Note it; do not panic over one run.</li>
  <li><strong>Named, but described wrongly.</strong> The wrong product line, the wrong location, a competitor's feature credited to you.</li>
  </ul>

  <h2>What to do with what you find</h2>

  <p>For each problem, name the page that should have settled it. Close out expired offers clearly on the page itself ("This offer ended 30 November") rather than deleting the page and leaving a gap. State your current policies in plain sentences near the top of the policy page. Then write the date next to each fix.</p>

  <p>Google's documentation on AI features states there are no extra requirements to appear in its AI results beyond being indexed and eligible to show with a snippet, so the practical work is keeping your ordinary pages clear and current.</p>

  <h2>What this test cannot tell you</h2>

  <p>It cannot tell you whether the weekend's campaigns drove any of what an engine says, or whether a fix will change an answer. Treat the second run as a way to see whether answers moved, not as proof that your changes worked. The honest sentence to write in your notes is "after we changed X, the answer on date Y was Z".</p>

  <div class="callout teal">
    <div class="callout-label">The short version</div>
    <p>Write down what you changed for the weekend and what has ended, ask the engines the questions a buyer would ask, twice, a few days apart, and fix each ended offer or old policy on the page itself, with a date.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-141", bid="BG-141", date="2026-12-28", date_label="December 28, 2026", read=6,
    tags=["Original Research", "US Cities", "Property Management"],
    title="Which Services AI Engines Say Local Property Managers Offer",
    seo_title="Services AI Engines Say Property Managers Offer",
    h1="Which Services AI Engines Say Local <em>Property Managers</em> Offer",
    h1_plain="Which Services AI Engines Say Local Property Managers Offer",
    subtitle="We read 98 AI answers about property managers in 20 US cities. ChatGPT, Claude, Gemini and Google AI Mode named 4.5 to 5.9 services per answer. Perplexity named 0.8, and 9 of its 20 answers named none.",
    meta_desc="In 98 AI answers about property managers across 20 US cities, collected in July 2026, 69 named tenant screening and 64 named leasing or rental marketing. Perplexity named at most 2 of either. Gemini named screening in 20 of 20.",
    og_desc="69 of 98 AI answers about property managers named tenant screening. Gemini: 20 of 20. Perplexity: 2 of 20. Four engines named 4.5 to 5.9 services per answer.",
    ld_desc="Original BrandGEO research counting which services (tenant screening, leasing, eviction, rent collection, financial reporting, maintenance, 24/7 emergency response, HOA work, owner or tenant portals, short-term rentals) ChatGPT, Claude, Gemini, Perplexity and Google AI Mode name in 98 answers about property managers across 20 US cities, collected on July 24 and 25, 2026.",
    keywords="property management ai visibility, chatgpt property manager recommendation, ai search tenant screening, perplexity property management answers, property manager services ai answers, local property management ai engines",
    about=["AI Visibility Research", "Local Search", "Property Management", "Services"],
    findings=[("4.4", "services named per property management answer on average, from 0.8 (Perplexity) to 5.9 (Gemini)"),
              ("69 of 98", "answers that named tenant screening, the most common service"),
              ("20 of 20", "Gemini answers that named tenant screening"),
              ("9 of 20", "Perplexity answers that named none of the ten services")],
    faq=[("Do AI engines say which services a property manager offers?",
          "Four of five do. In 98 answers about property managers across 20 US cities, collected in July 2026, ChatGPT, Claude, Gemini and Google AI Mode named between 4.5 and 5.9 of ten services per answer. Perplexity named 0.8, and 9 of its 20 answers named none."),
         ("Which property management services do AI engines name most?",
          "Tenant screening (69 of 98 answers), leasing or rental marketing (64), eviction (54), rent collection (46) and financial reporting or owner statements (44). Owner or tenant portals (20) and short-term rentals (17) came last."),
         ("Why does Perplexity name so few services?",
          "We cannot say why. We can say what it wrote: its answers named a service in 2 of 20 cases for screening and leasing, 1 for eviction and 0 for rent collection, maintenance, portals and reporting."),
         ("Should a property manager list its services on its website?",
          "This study cannot show that doing so changes what an engine says about a firm. It shows that four of five engines described the firms they named by service, so a buyer reading those answers sees a firm's services next to its name.")],
    related=[("/bg-113.html", "BG-113", "How Often AI Answers Name a National Brand Next to Local Property Managers",
              "National brands in property management answers, counted on the same rows."),
             ("/bg-110.html", "BG-110", "What Fees AI Engines Quote When They Recommend Lawyers, Agents and Property Managers",
              "Management fees and other charges, counted on the same answers."),
             ("/bg-112.html", "BG-112", "The Facts AI Engines Attach to the Local Firms They Recommend",
              "Years in business, board certification and awards, counted across all trades.")],
    cta_h="See which services AI engines attach to your firm",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-141.png",
        kicker="BG-141 · Original Research",
        lines=[[("Services in", "w")], [("PM Answers", "g")]],
        sub=["98 property management answers,",
             "July 2026, 20 US cities."],
        stats=[("69 of 98", "named tenant", "screening"),
               ("20 of 20", "Gemini answers", "named screening"),
               ("2 of 20", "Perplexity answers", "named screening"),
               ("4.4", "services per answer", "BrandGEO, July 2026"),],
        footer="Services in AI Answers",
    ),
    body="""  <p>Ask an AI engine for the best property manager in your city and most answers say more than a name. They say what the firm does: screens tenants, collects rent, handles evictions, runs a portal. We counted which of ten services each engine names, and read a sample of the passages by hand to see whether a service was attached to a firm or put to the buyer as a question to ask.</p>

  <p><strong>The engines named 4.4 of the ten services per answer on average, and 54 of 98 answers named five or more.</strong> The average hides a split. ChatGPT, Claude, Gemini and Google AI Mode named between 4.5 and 5.9. Perplexity named 0.8, and 9 of its 20 answers named none of the ten.</p>

  <div class="callout">
    <div class="callout-label">How this was measured, and what it cannot tell you</div>
    <p>We asked the same property manager question in each of 20 US cities. ChatGPT, Claude, Gemini, Perplexity and Google AI Mode answered on July 24 and 25, 2026, and 98 usable answers came back (ChatGPT 19 and Google AI Mode 19, Claude 20, Gemini 20, Perplexity 20). We searched the answer text for ten services, each with a word pattern written for the service itself (for example "tenant screening", "background check", "rent collection", "owner portal"), and counted the answers that matched. Bare words such as "maintenance" were left out because they also match advice about the buyer's own property, so the maintenance count is a lower bound.</p>
    <p>We read 14 matching passages by hand. In 11 the service was attached to a firm; in 3 it was a question for the buyer to put to a firm, such as how it handles evictions. We did not sort every match. Stored Claude answers are cut at about 3,800 characters and ChatGPT and Google AI Mode answers at 10,000, so counts for those engines are lower bounds. We count what the engines wrote. We did not check whether any firm really offers a service, and we cannot say why an engine described a firm as it did.</p>
  </div>

  <h2>Which services come up</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Service</th><th>ChatGPT (19)</th><th>Claude (20)</th><th>Gemini (20)</th><th>Google AI Mode (19)</th><th>Perplexity (20)</th><th>All (98)</th></tr></thead>
    <tbody>
      <tr><td>Tenant screening</td><td>13</td><td>15</td><td>20</td><td>19</td><td>2</td><td>69</td></tr>
      <tr><td>Leasing or rental marketing</td><td>19</td><td>13</td><td>12</td><td>18</td><td>2</td><td>64</td></tr>
      <tr><td>Eviction</td><td>16</td><td>12</td><td>15</td><td>10</td><td>1</td><td>54</td></tr>
      <tr><td>Rent collection</td><td>9</td><td>14</td><td>16</td><td>7</td><td>0</td><td>46</td></tr>
      <tr><td>Financial reporting or owner statements</td><td>11</td><td>7</td><td>15</td><td>11</td><td>0</td><td>44</td></tr>
      <tr><td>Maintenance coordination or repairs</td><td>3</td><td>12</td><td>15</td><td>11</td><td>0</td><td>41</td></tr>
      <tr><td>24/7 or emergency service</td><td>5</td><td>8</td><td>12</td><td>14</td><td>0</td><td>39</td></tr>
      <tr><td>HOA or community association</td><td>8</td><td>4</td><td>6</td><td>9</td><td>8</td><td>35</td></tr>
      <tr><td>Owner or tenant portal, app</td><td>8</td><td>4</td><td>4</td><td>4</td><td>0</td><td>20</td></tr>
      <tr><td>Short-term or vacation rental</td><td>4</td><td>0</td><td>2</td><td>8</td><td>3</td><td>17</td></tr>
      <tr><td>Average services per answer</td><td>5.1</td><td>4.5</td><td>5.9</td><td>5.8</td><td>0.8</td><td>4.4</td></tr>
      <tr><td>Answers naming five or more</td><td>13</td><td>9</td><td>16</td><td>16</td><td>0</td><td>54</td></tr>
    </tbody>
  </table>
  </div>

  <h2>The spread is between engines, not between services</h2>

  <p>Tenant screening and leasing led the list for the four engines that named services at all. Gemini named screening in all 20 of its answers and Google AI Mode in all 19, while ChatGPT named leasing in all 19. The ranking of services was close to the same for each of the four. What changed from engine to engine was how many they named: Gemini and Google AI Mode averaged 5.9 and 5.8, Claude 4.5.</p>

  <p>Perplexity is the exception. It named screening and leasing in 2 of 20 answers each, eviction in 1, and rent collection, maintenance, reporting, emergency service and portals in none. Its one service near the others' rate was HOA or community association work, 8 of 20 against 4 to 9 elsewhere. We did not sort whether those 8 describe a firm or the buyer's own association, so we do not read anything into them.</p>

  <h2>What a mention looks like</h2>

  <p>In the 11 passages where a service was attached to a firm, the engine wrote it as a list in the firm's description, often next to a review score: marketing, screening, rent collection, reports, maintenance coordination. In the other 3 the same words appeared in a checklist for the buyer: ask how a firm handles evictions, ask what a maintenance markup is. A count of mentions alone cannot tell the two apart, which is why we read a sample.</p>

  <p>The least common services were the narrow ones. Owner or tenant portals came up in 20 of 98 answers and short-term rentals in 17. A firm that is known for either cannot assume an engine will say so.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>Ask the five engines who the best property managers in your city are, and write down the services each one attaches to your firm and to the firms named next to you. If an engine describes your firm without the service you are known for, or credits you with one you do not offer, that is the gap to look at.</p>
    <p>On your own site, give each service you offer its own plain page: tenant screening criteria, how rent is collected, what an eviction costs the owner, how the owner portal works. This study cannot show that doing so changes which firms an engine names or what it says about them. It shows that four of five engines describe firms by service, and which services they reach for first.</p>
  </div>""",
))


ARTICLES_DAILY.append(dict(
    slug="bg-142", bid="BG-142", date="2026-12-29", date_label="December 29, 2026", read=6,
    tags=["Original Research", "US Cities", "Immigration Law"],
    title="Which Kinds of Immigration Case AI Engines Say a Lawyer Handles",
    seo_title="Immigration Case Types AI Engines Name",
    h1="Which Kinds of <em>Immigration Case</em> AI Engines Say a Lawyer Handles",
    h1_plain="Which Kinds of Immigration Case AI Engines Say a Lawyer Handles",
    subtitle="We read 97 AI answers about immigration lawyers in 20 US cities. Removal defense, family cases, citizenship and asylum came up in most of them. Employment cases came up in 18 of 19 ChatGPT answers and 3 of 20 Perplexity answers.",
    meta_desc="In 97 AI answers about immigration lawyers across 20 US cities, collected in July 2026, 94 named deportation or removal defense and 63 named employment-based cases. Perplexity named employment cases in 3 of 20 answers, ChatGPT in 18 of 19.",
    og_desc="63 of 97 AI answers about immigration lawyers named employment-based cases. ChatGPT: 18 of 19. Perplexity: 3 of 20. Removal defense: 94 of 97.",
    ld_desc="Original BrandGEO research counting which kinds of immigration case (family, employment-based, asylum, removal defense, citizenship, humanitarian visas) ChatGPT, Claude, Gemini, Perplexity and Google AI Mode name in 97 answers about immigration lawyers across 20 US cities, collected on July 24 and 25, 2026.",
    keywords="immigration lawyer ai visibility, chatgpt immigration attorney recommendation, ai search immigration case types, perplexity immigration lawyer answers, employment-based immigration ai answers, local immigration law ai engines",
    about=["AI Visibility Research", "Local Search", "Immigration Law", "Case Types"],
    findings=[("94 of 97", "answers that named deportation or removal defense, the most common case type"),
              ("63 of 97", "answers that named employment-based cases, from 3 of 20 (Perplexity) to 18 of 19 (ChatGPT)"),
              ("36 of 97", "answers that named a humanitarian category: DACA, U visa, VAWA or T visa"),
              ("4.6", "case types named per answer on average, from 3.5 (Perplexity) to 5.5 (ChatGPT)")],
    faq=[("Do AI engines say which kinds of immigration case a lawyer handles?",
          "Yes, and most name several. In 97 answers about immigration lawyers across 20 US cities, collected in July 2026, 84 named four or more of six case types. ChatGPT, Claude, Gemini and Google AI Mode named between 4.3 and 5.5 per answer. Perplexity named 3.5."),
         ("Which immigration case types do AI engines name most?",
          "Deportation or removal defense (94 of 97 answers), family-based cases (89), citizenship or naturalization (85), asylum (83) and employment-based cases (63). Humanitarian categories such as DACA, U visa, VAWA and T visa came last, in 36 answers."),
         ("Why does Perplexity rarely name employment-based cases?",
          "We cannot say why. We can say what it wrote: 3 of its 20 answers contained an employment term, and in all 3 the term was advice to the buyer or an offer to narrow the search, not a description of a firm."),
         ("Should an immigration firm list its case types on its website?",
          "This study cannot show that doing so changes what an engine says about a firm. It shows that engines describe firms by case type, and that the case types they name differ by engine, so a firm that does employment work will be described that way by some engines and not by others.")],
    related=[("/bg-117.html", "BG-117", "How AI Engines Use AILA When They Recommend Immigration Lawyers",
              "The professional association engines cite, counted on the same immigration rows."),
             ("/bg-118.html", "BG-118", "Which Case Types AI Engines Attach to Personal Injury Firms",
              "The same count for personal injury firms, with the same method."),
             ("/bg-112.html", "BG-112", "The Facts AI Engines Attach to the Local Firms They Recommend",
              "Years in business, board certification and awards, counted across all trades.")],
    cta_h="See which case types AI engines attach to your firm",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-142.png",
        kicker="BG-142 \u00b7 Original Research",
        lines=[[("Immigration", "w")], [("Case Types", "g")]],
        sub=["97 immigration lawyer answers,",
             "July 2026, 20 US cities."],
        stats=[("94 of 97", "named removal", "defense"),
               ("18 of 19", "ChatGPT answers named", "employment cases"),
               ("3 of 20", "Perplexity answers named", "employment cases"),
               ("4.6", "case types per answer", "BrandGEO, July 2026"),],
        footer="Case Types in AI Answers",
    ),
    body="""  <p>Ask an AI engine for a good immigration lawyer in your city and the answer usually says what kind of case each firm takes: family petitions, work visas, asylum, deportation defense. We counted which of six case types each engine names, and read the answers that mention employment cases by hand to see whether the term described a firm or was advice to the buyer.</p>

  <p><strong>Deportation or removal defense appeared in 94 of 97 answers, family cases in 89, citizenship in 85 and asylum in 83. Employment-based cases appeared in 63, and that count depends almost entirely on the engine.</strong> ChatGPT named them in 18 of 19 answers. Perplexity named them in 3 of 20.</p>

  <div class="callout">
    <div class="callout-label">How this was measured, and what it cannot tell you</div>
    <p>We asked the same immigration lawyer question in each of 20 US cities. ChatGPT, Claude, Gemini, Perplexity and Google AI Mode answered on July 24 and 25, 2026, and 97 usable answers came back (ChatGPT 19, Claude 20, Gemini 20, Google AI Mode 18, Perplexity 20). We searched the answer text for six groups of terms and counted the answers that matched: family (family-based, marriage-based, spousal), employment (H-1B, employment-based, business immigration, work visa, EB categories, PERM), asylum, removal (deportation, removal defense or proceedings, immigration court), citizenship (citizenship, naturalization) and humanitarian (DACA, U visa, VAWA, T visa). "Green card" was left out of the family group because it also appears in generic process text.</p>
    <p>For employment terms in Claude, Gemini and Perplexity answers we read every matching passage by hand. We did not read the ChatGPT and Google AI Mode matches, so their counts are counts of the words, not of firm descriptions. Stored Claude answers are cut at about 3,800 characters and ChatGPT and Google AI Mode answers at 10,000, so counts for those engines are lower bounds. We count what the engines wrote. We did not check whether any firm really handles a case type, and we cannot say why an engine described a firm as it did.</p>
  </div>

  <h2>Which case types come up</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Case type</th><th>ChatGPT (19)</th><th>Claude (20)</th><th>Gemini (20)</th><th>Google AI Mode (18)</th><th>Perplexity (20)</th><th>All (97)</th></tr></thead>
    <tbody>
      <tr><td>Deportation or removal defense</td><td>19</td><td>19</td><td>18</td><td>18</td><td>20</td><td>94</td></tr>
      <tr><td>Family-based</td><td>16</td><td>19</td><td>18</td><td>18</td><td>18</td><td>89</td></tr>
      <tr><td>Citizenship or naturalization</td><td>19</td><td>19</td><td>17</td><td>17</td><td>13</td><td>85</td></tr>
      <tr><td>Asylum</td><td>19</td><td>15</td><td>17</td><td>17</td><td>15</td><td>83</td></tr>
      <tr><td>Employment-based</td><td>18</td><td>16</td><td>11</td><td>15</td><td>3</td><td>63</td></tr>
      <tr><td>DACA, U visa, VAWA or T visa</td><td>14</td><td>6</td><td>4</td><td>11</td><td>1</td><td>36</td></tr>
      <tr><td>Answers naming four or more types</td><td>19</td><td>19</td><td>17</td><td>18</td><td>11</td><td>84</td></tr>
      <tr><td>Average case types per answer</td><td>5.5</td><td>4.7</td><td>4.3</td><td>5.3</td><td>3.5</td><td>4.6</td></tr>
    </tbody>
  </table>
  </div>

  <h2>The first four types are close to universal</h2>

  <p>Removal defense, family, citizenship and asylum each appeared in at least 83 of 97 answers, and no engine dropped below 13 of 20 on any of them. The engines agree on the core of what an immigration lawyer is described as doing. They part on the two types at the end of the list.</p>

  <h2>Employment cases split the engines</h2>

  <p>ChatGPT named employment cases in 18 of 19 answers, Claude in 16 of 20, Google AI Mode in 15 of 18 and Gemini in 11 of 20. Perplexity named them in 3 of 20. We read every matching answer from Claude, Gemini and Perplexity (16, 11 and 3 answers). In Claude, 15 of 16 answers attached an employment term to a firm, for example a firm described as handling H-1B petitions or business immigration, and 1 used it only as advice: whether you need a green card, a work visa or asylum. In Gemini the split was 10 of 11 and 1. In Perplexity none of the 3 described a firm. All 3 were advice to the buyer ("a focus on the type of case you have: family-based, employment-based") or an offer to narrow the search by case type.</p>

  <p>So for Claude and Gemini the counts mostly describe firms. For Perplexity the 3 do not describe any firm, and the engine's answers did not say that any firm in the city does employment work. We cannot say why, and we did not test whether a different question would change it.</p>

  <h2>Humanitarian categories are the rarest</h2>

  <p>DACA, U visa, VAWA or T visa appeared in 36 of 97 answers: 14 of 19 for ChatGPT and 11 of 18 for Google AI Mode, against 6 of 20 for Claude, 4 of 20 for Gemini and 1 of 20 for Perplexity. A firm known mainly for this work cannot assume an engine will mention it. We did not read these passages, so we do not know how many describe firms.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>Ask the five engines who the best immigration lawyers in your city are, and write down the case types each one attaches to your firm and to the firms named next to you. If an engine describes your firm as family-only when you also handle work visas, or leaves out a humanitarian practice, that is the gap to look at.</p>
    <p>On your own site, give each case type you handle its own plain page: who qualifies, what the process involves, what it costs. This study cannot show that doing so changes which firms an engine names or what it says about them. It shows that engines describe firms by case type, and that employment and humanitarian work are named far less evenly across engines than family, removal and asylum work.</p>
  </div>""",
))


ARTICLES_DAILY.append(dict(
    slug="bg-143", bid="BG-143", date="2026-12-30", date_label="December 30, 2026", read=6,
    tags=["Original Research", "US Cities", "Real Estate"],
    title="What AI Engines Say Local Real Estate Agents Specialize In",
    seo_title="What AI Says Real Estate Agents Specialize In",
    h1="What AI Engines Say Local <em>Real Estate Agents</em> Specialize In",
    h1_plain="What AI Engines Say Local Real Estate Agents Specialize In",
    subtitle="We read 97 AI answers about real estate agents in 20 US cities. Luxury and first-time buyers came up most. Which engine you ask changes how often: investors appeared in 12 of 19 ChatGPT answers and 1 of 20 Perplexity answers.",
    meta_desc="In 97 AI answers about real estate agents across 20 US cities, collected in July 2026, 69 named first-time buyers and 63 named luxury. Investors appeared in 12 of 19 ChatGPT answers and 1 of 20 Perplexity answers.",
    og_desc="69 of 97 AI answers about real estate agents named first-time buyers, 63 named luxury. Investors: ChatGPT 12 of 19, Perplexity 1 of 20.",
    ld_desc="Original BrandGEO research counting which specialties (luxury, first-time buyers, condos, investors, relocation, new construction) ChatGPT, Claude, Gemini, Perplexity and Google AI Mode name in 97 answers about real estate agents across 20 US cities, collected on July 24 and 25, 2026.",
    keywords="real estate agent ai visibility, chatgpt real estate agent recommendation, ai search luxury real estate agents, first-time buyer agent ai answers, perplexity real estate agents, local real estate agent ai engines",
    about=["AI Visibility Research", "Local Search", "Real Estate", "Agent Specialties"],
    findings=[("69 of 97", "answers that named first-time buyers, from 11 of 20 (Perplexity) to 18 of 19 (ChatGPT)"),
              ("63 of 97", "answers that named luxury, from 6 of 20 (Perplexity) to 17 of 20 (Claude)"),
              ("34 of 97", "answers that named investors, from 1 of 20 (Perplexity) to 12 of 19 (ChatGPT)"),
              ("16 of 20", "luxury passages we read by hand that attached the word to a named agent, team or brokerage")],
    faq=[("Do AI engines say what a real estate agent specializes in?",
          "Often. In 97 answers about real estate agents across 20 US cities, collected in July 2026, 69 named first-time buyers and 63 named luxury. Condos appeared in 42 answers, investors in 34, relocation in 30 and new construction in 17."),
         ("Which engine names the most specialties for agents?",
          "The answer depends on the specialty. Claude named luxury in 17 of 20 answers, ChatGPT named first-time buyers in 18 of 19 and Google AI Mode named condos in 13 of 18. Stored Claude answers are cut at about 3,800 characters, so we do not rank engines by how many specialties they name."),
         ("Does a luxury mention mean the engine calls an agent a luxury specialist?",
          "Not always. We read 20 luxury passages. In 16 the word described a named agent, team or brokerage. In 4 it was general advice or a price filter for the buyer, such as a budget list that reads starter home, condo, family home, luxury."),
         ("What should a real estate agent do with this?",
          "Ask each engine who the best agents are in your city and write down which specialty it attaches to you and to the agents named next to you. This study cannot show that listing a specialty on your site changes what an engine says. It shows that the specialties engines name differ by engine.")],
    related=[("/bg-114.html", "BG-114", "Which National Brokerage Brands AI Engines Name for Real Estate",
              "The brokerage brands counted on the same real estate answers."),
             ("/bg-141.html", "BG-141", "Which Services AI Engines Say Local Property Managers Offer",
              "The same kind of count for property managers, with the same method."),
             ("/bg-142.html", "BG-142", "Which Kinds of Immigration Case AI Engines Say a Lawyer Handles",
              "Case types counted on immigration lawyer answers.")],
    cta_h="See which specialties AI engines attach to your name",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-143.png",
        kicker="BG-143 \u00b7 Original Research",
        lines=[[("Agent", "w")], [("Specialties", "g")]],
        sub=["97 real estate agent answers,",
             "July 2026, 20 US cities."],
        stats=[("69 of 97", "named", "first-time buyers"),
               ("63 of 97", "named", "luxury"),
               ("12 of 19", "ChatGPT named investors;", "Perplexity 1 of 20"),
               ("16 of 20", "luxury passages tied", "to a named agent"),],
        footer="Agent Specialties in AI Answers",
    ),
    body="""  <p>Ask an AI engine for a good real estate agent in your city and the answer often says what each agent or brokerage is known for: luxury homes, first-time buyers, condos, investors. We counted six specialties across five engines, then read 20 of the luxury passages by hand to see whether the word described an agent or was advice to the buyer.</p>

  <p><strong>First-time buyers appeared in 69 of 97 answers and luxury in 63. Condos appeared in 42, investors in 34, relocation in 30 and new construction in 17.</strong> The engines do not agree on the mix. Claude named luxury in 17 of 20 answers and Perplexity in 6 of 20. ChatGPT named investors in 12 of 19 answers and Perplexity in 1 of 20.</p>

  <div class="callout">
    <div class="callout-label">How this was measured, and what it cannot tell you</div>
    <p>We asked the same real estate agent question in each of 20 US cities. ChatGPT, Claude, Gemini, Perplexity and Google AI Mode answered on July 24 and 25, 2026, and 97 usable answers came back (ChatGPT 19, Claude 20, Gemini 20, Google AI Mode 18, Perplexity 20). We searched the answer text for six groups of terms and counted the answers that matched: luxury; first-time buyer or first-time homebuyer; condo or condominium; investor or investment property; relocation (any word starting "relocat"); and new construction or new build.</p>
    <p>We read 20 luxury passages by hand, four per engine, and the other five counts are counts of the words, not of agent descriptions. Stored Claude answers are cut at about 3,800 characters and ChatGPT and Google AI Mode answers at 10,000, so counts for those engines are lower bounds, and we do not rank engines by how many specialties they name. We count what the engines wrote. We did not check whether any agent really specializes in anything, and we cannot say why an engine described an agent as it did. No agent is named in this article.</p>
  </div>

  <h2>Which specialties come up</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Specialty</th><th>ChatGPT (19)</th><th>Claude (20)</th><th>Gemini (20)</th><th>Google AI Mode (18)</th><th>Perplexity (20)</th><th>All (97)</th></tr></thead>
    <tbody>
      <tr><td>First-time buyers</td><td>18</td><td>13</td><td>12</td><td>15</td><td>11</td><td>69</td></tr>
      <tr><td>Luxury</td><td>11</td><td>17</td><td>13</td><td>16</td><td>6</td><td>63</td></tr>
      <tr><td>Condos</td><td>11</td><td>8</td><td>4</td><td>13</td><td>6</td><td>42</td></tr>
      <tr><td>Investors</td><td>12</td><td>3</td><td>7</td><td>11</td><td>1</td><td>34</td></tr>
      <tr><td>Relocation</td><td>11</td><td>4</td><td>4</td><td>8</td><td>3</td><td>30</td></tr>
      <tr><td>New construction</td><td>7</td><td>1</td><td>4</td><td>3</td><td>2</td><td>17</td></tr>
    </tbody>
  </table>
  </div>

  <h2>Each engine leans a different way</h2>

  <p>ChatGPT named first-time buyers in 18 of 19 answers, and it was the engine that named investors, relocation and new construction most often. Claude named luxury in 17 of 20, ahead of its first-time buyer count of 13. Google AI Mode named luxury in 16 of 18 and condos in 13 of 18, the highest condo count. Gemini named condos in 4 of 20 answers, the lowest.</p>

  <p>Perplexity had the lowest count on luxury (6 of 20) and on investors (1 of 20). Its answers are not cut at a character limit the way Claude's are, so the low count is not explained by the cut. We did not test whether a different question would change it.</p>

  <h2>What "luxury" meant in the answers we read</h2>

  <p>We read 20 passages containing the word, four from each engine. In 16 the word described a named agent, team or brokerage: a brokerage described as luxury, an agent called a fit for the high-end segment, or a table row listing luxury as a specialty. In 4 it did not describe anyone. Those were general advice ("some brokerages specialize in that niche"), a neighborhood remark about what agents in a city handle, and a budget list in which luxury was one of the price tiers the buyer might pick.</p>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Engine</th><th>Passages read</th><th>Tied to an agent, team or brokerage</th><th>Advice or buyer filter</th></tr></thead>
    <tbody>
      <tr><td>ChatGPT</td><td>4</td><td>4</td><td>0</td></tr>
      <tr><td>Claude</td><td>4</td><td>3</td><td>1</td></tr>
      <tr><td>Gemini</td><td>4</td><td>2</td><td>2</td></tr>
      <tr><td>Google AI Mode</td><td>4</td><td>4</td><td>0</td></tr>
      <tr><td>Perplexity</td><td>4</td><td>3</td><td>1</td></tr>
      <tr><td>All</td><td>20</td><td>16</td><td>4</td></tr>
    </tbody>
  </table>
  </div>

  <p>Twenty passages is a small sample, four per engine, so the split by engine is only a description of what we read. The point is narrower: a count of the word overstates how often engines call an agent a specialist, and the other five counts in the first table carry the same risk because we did not read them.</p>

  <h2>Brokerages and agents are mixed together</h2>

  <p>In several passages the specialty belonged to a brokerage, and the answer then listed agents under it. That is why we separate this study from BG-114, which counted national brokerage brands. Here the question is only what specialty the answer attaches to the thing it recommends, whether that is a person, a team or a firm.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>Ask the five engines who the best real estate agents are in your city, then write down which specialty each one attaches to you and to the agents named next to you. If an engine files you under luxury when most of your sales are first-time buyers, or never mentions condos when you sell mostly condos, that is the gap to look at.</p>
    <p>On your own site, give each kind of buyer you serve its own plain page: who it is for, what the process involves, what a recent sale looked like. This study cannot show that doing so changes which agents an engine names or what it says about them. It shows that engines describe agents by specialty, and that the specialties they name differ by engine.</p>
  </div>""",
))


ARTICLES_DAILY.append(dict(
    slug="bg-144", bid="BG-144", date="2026-12-31", date_label="December 31, 2026", read=6,
    tags=["Original Research", "US Cities", "Local Search"],
    title="Which AI Engines Put Web Links in Local Firm Recommendations",
    seo_title="Which AI Engines Link in Local Answers",
    h1="Which AI Engines Put <em>Web Links</em> in Local Firm Recommendations",
    h1_plain="Which AI Engines Put Web Links in Local Firm Recommendations",
    subtitle="We checked 585 AI answers about local firms in 20 US cities for written web links. ChatGPT and Google AI Mode linked in nearly every answer. Gemini and Perplexity linked in none, and Claude in 7 of 120.",
    meta_desc="In 585 AI answers about local firms across 20 US cities, collected in July 2026, 231 contained a web link. ChatGPT linked in 113 of 114, Google AI Mode in 111 of 111, Claude in 7 of 120, Gemini and Perplexity in none.",
    og_desc="231 of 585 AI answers about local firms contained a web link: ChatGPT 113 of 114, Google AI Mode 111 of 111, Claude 7 of 120, Gemini 0, Perplexity 0.",
    ld_desc="Original BrandGEO research counting written web links in 585 answers from ChatGPT, Claude, Gemini, Perplexity and Google AI Mode about local firms in 20 US cities, collected in July 2026, with a split of where the links point.",
    keywords="ai answers web links, chatgpt links local business, google ai mode links to firm website, which ai engines link to sources, local firm website ai visibility, ai search link to website",
    about=["AI Visibility Research", "Local Search", "Links in AI Answers", "Local Firms"],
    findings=[("231 of 585", "answers that carried a written web link"),
              ("113 of 114", "ChatGPT answers with a link, against 111 of 111 for Google AI Mode"),
              ("0", "links written in 120 Gemini answers and 120 Perplexity answers"),
              ("65% and 30%", "share of ChatGPT and Google AI Mode links that point to a directory, ranking, reference or platform host")],
    faq=[("Do AI engines put web links in their answers about local firms?",
          "Some do. In 585 answers collected in July 2026 across 20 US cities, 231 contained a written web link. ChatGPT had one in 113 of 114 answers and Google AI Mode in 111 of 111. Claude had one in 7 of 120. Gemini and Perplexity had none in the stored text."),
         ("Does a missing link mean the engine showed no sources?",
          "Not necessarily. We counted links written in the stored answer text. An engine can show sources in its own interface that are not part of the text we stored, and the source field in our database is empty for every answer, so this study says nothing about sources an interface displayed beside the answer."),
         ("Where do the links point?",
          "It differs by engine. We sorted every markdown link by its host against a list of directories, rankings, reference sites, platforms and government sites. 626 of 960 ChatGPT links matched that list. 632 of 2,141 Google AI Mode links did. The rest went to hosts outside the list, mostly firm sites, but that group is unsorted."),
         ("What should a local firm check?",
          "Ask ChatGPT and Google AI Mode for the best firms in your category and city, then click the address behind your name. If it points to a directory profile instead of your own site, or to a page with an old phone number, that is the page the engine is sending buyers to.")],
    related=[("/bg-106.html", "BG-106", "The Directories AI Engines Name When They Recommend Local Professionals",
              "The platforms engines name in the text, counted by engine."),
             ("/bg-109.html", "BG-109", "How Often AI Engines Give a Street Address or Phone Number for the Firms They Name",
              "What else engines write next to a firm's name."),
             ("/bg-143.html", "BG-143", "What AI Engines Say Local Real Estate Agents Specialize In",
              "Another count on the same July 2026 answers.")],
    cta_h="See which pages AI engines send buyers to for your name",
    cta_p="Run the free check on your own domain. Gemini answers real buyer questions about it in under 60 seconds. No signup and no card.",
    og=dict(
        fname="og-bg-144.png",
        kicker="BG-144 \u00b7 Original Research",
        lines=[[("Links in", "w")], [("AI Answers", "g")]],
        sub=["585 answers about local firms,",
             "July 2026, 20 US cities."],
        stats=[("113 of 114", "ChatGPT answers", "had a link"),
               ("111 of 111", "Google AI Mode answers", "had a link"),
               ("7 of 120", "Claude answers", "had a link"),
               ("0 of 240", "Gemini and Perplexity", "answers had a link"),],
        footer="Web Links in AI Answers",
    ),
    body="""  <p>When an AI engine recommends a local firm, the buyer's next step is often a click. Whether there is anything to click depends on the engine. We counted the written web links in 585 stored answers about law firms, real estate agents, property managers and other local firms in 20 US cities, then looked at where the links from the two engines that write them point.</p>

  <p><strong>231 of 585 answers contained a link. ChatGPT had one in 113 of 114 answers and Google AI Mode in 111 of 111. Claude had one in 7 of 120. Gemini and Perplexity had none.</strong></p>

  <div class="callout">
    <div class="callout-label">How this was measured, and what it cannot tell you</div>
    <p>Basis: 585 answers with status ok from 20 US city accounts, collected on July 24 and 25, 2026, from five engines: ChatGPT, Claude, Gemini, Perplexity and Google AI Mode. Six questions per city, in order: personal injury lawyers, real estate agents, property managers, immigration lawyers, and two questions specific to the city.</p>
    <p>A link here means <code>http://</code>, <code>https://</code> or <code>www.</code> written in the stored answer text. The source field in our database is empty for every answer, so we did not use it. An engine can show sources beside its answer in its own interface that are not in the text we stored. This study cannot say whether Gemini or Perplexity do. It counts only what the stored answer wrote.</p>
    <p>Stored ChatGPT and Google AI Mode text is cut at 10,000 characters and Claude's at about 3,800, so counts of links are lower bounds. We sorted links by host against a list we wrote ourselves; the groups are rough and are described below.</p>
  </div>

  <h2>Two engines link almost every time</h2>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Engine</th><th>Answers</th><th>With a written link</th><th>Links written (markdown form)</th></tr></thead>
    <tbody>
      <tr><td>ChatGPT</td><td>114</td><td>113</td><td>960</td></tr>
      <tr><td>Google AI Mode</td><td>111</td><td>111</td><td>2,141</td></tr>
      <tr><td>Claude</td><td>120</td><td>7</td><td>not counted</td></tr>
      <tr><td>Gemini</td><td>120</td><td>0</td><td>0</td></tr>
      <tr><td>Perplexity</td><td>120</td><td>0</td><td>0</td></tr>
      <tr><td>All</td><td>585</td><td>231</td><td></td></tr>
    </tbody>
  </table>
  </div>

  <p>The split is between engines, not between questions. Each of the six question types had a link in 37 to 41 answers out of 97 to 99, and every one of the 20 cities had at least one linked answer for every question type. In the two linking engines, a link appeared in all but one of the 225 answers.</p>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Question</th><th>Answers</th><th>With a link</th></tr></thead>
    <tbody>
      <tr><td>Personal injury lawyers</td><td>97</td><td>37</td></tr>
      <tr><td>Real estate agents</td><td>97</td><td>41</td></tr>
      <tr><td>Property managers</td><td>98</td><td>38</td></tr>
      <tr><td>Immigration lawyers</td><td>97</td><td>40</td></tr>
      <tr><td>City question 5</td><td>97</td><td>37</td></tr>
      <tr><td>City question 6</td><td>99</td><td>38</td></tr>
    </tbody>
  </table>
  </div>

  <p>Claude's 7 linked answers were 4 on the real estate question and 3 on the immigration question. We do not know why, and we do not guess.</p>

  <h2>Where the links point</h2>

  <p>Google AI Mode writes more links per answer: 2,141 markdown links in 111 answers, against 960 in 113 for ChatGPT. We sorted each link's host against a list of directories, rankings, reference sites, platforms, social sites and government sites, and counted everything else as outside the list.</p>

  <div class="compare-table-wrap">
  <table class="compare-table">
    <thead><tr><th>Engine</th><th>Links</th><th>Host on our directory, ranking, reference or platform list</th><th>Host outside the list</th><th>Answers with at least one link outside the list</th></tr></thead>
    <tbody>
      <tr><td>ChatGPT</td><td>960</td><td>626 (65%)</td><td>334</td><td>92 of 113</td></tr>
      <tr><td>Google AI Mode</td><td>2,141</td><td>632 (30%)</td><td>1,509</td><td>111 of 111</td></tr>
    </tbody>
  </table>
  </div>

  <p>The outside group is not a count of firm sites. It also holds news sites, brokerage brands, software vendors and anything our list missed, so read it as an upper bound on firm sites. The list is ours and a different list would move both percentages. The comparison between the two engines is the part to trust: ChatGPT sent about two links in three to a directory, ranking or reference host, and Google AI Mode about one in three.</p>

  <h2>What we saw reading 12 answers</h2>

  <p>We read the link text and the host of the first six linked answers per engine, ordered by id. In five of ChatGPT's six answers, most links went to directories, ranking lists, a property listing site, an encyclopedia page or a lawyer-rating site, and the link text was often the name of that site. The sixth, a commercial real estate answer, linked to the brokerages' own sites.</p>

  <p>In all six Google AI Mode answers, a share of the links went to firm sites. The link text was typically the firm's name, a street address, or the word "Website". Across all Google AI Mode answers, 132 links had link text that began with a digit, mostly street addresses, and 36 read "Website" or "Directions"; in ChatGPT answers, 5 began with a digit and none read "Website" or "Directions". Directions links went to a map host.</p>

  <p>Twelve answers is a small read, six per engine, so it describes what we saw. It does not measure a rate.</p>

  <h2>Links are one more place a firm's details can be wrong</h2>

  <p>In BG-109 we counted how often engines write a street address or phone number next to a firm's name. A link is another detail of the same kind: the address behind the firm's name is a page the engine chose, and the buyer lands there. We did not check whether any link in this study was the firm's own site, was live, or showed correct details, and we do not claim any was wrong. The count shows that, for ChatGPT and Google AI Mode, there is a link to check in almost every answer.</p>

  <div class="callout teal">
    <div class="callout-label">What to do with this</div>
    <p>Ask ChatGPT and Google AI Mode for the best firms in your category and city. Find your name, then click the address behind it. Write down where it lands: your own site, a directory profile, a map listing or a ranking page. If it is a page you do not control, check that its phone number, address and hours match what you want a buyer to see.</p>
    <p>Gemini and Perplexity wrote no links in the text we stored, and Claude wrote them rarely, so for those three there is nothing to click in the stored text. This study cannot show that fixing a page changes which firms an engine names or how it links to them. It shows that two engines send buyers to a link almost every time, and that the pages behind those links are worth a look.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-145", bid="BG-145", date="2027-01-01", date_label="January 1, 2027", read=4,
    tags=['How To', 'Analytics', 'AI Referrals'],
    title='AI Referrals in Holiday Analytics: What a Visit Shows',
    h1='Reading Holiday Analytics for <em>AI Referrals</em>',
    h1_plain='Reading Holiday Analytics for AI Referrals',
    seo_title='Reading Holiday Analytics for AI Referrals',
    subtitle='The holiday season is over and your analytics may show visits from AI products. Here is what those visits can support, what they cannot, and how to carry the reading into 2027.',
    meta_desc='AI referral visits in your holiday analytics show some clicks from AI products. What that line supports in a season review, and what it leaves out.',
    og_desc='Visits from AI products in your holiday analytics: what the line can support, what it leaves out, and how to report it next to repeated-run results.',
    ld_desc="BrandGEO guide to reading AI referral traffic after the holiday season: what it shows, what it misses (influence without a click, visits without a referrer, Google's AI features counted as organic search), and how to report it.",
    keywords='ai referral traffic analytics, chatgpt referral traffic, ga4 ai assistant channel, holiday analytics ai, ai visits no referrer, report ai traffic 2027',
    about=['AI Visibility', 'Web Analytics', 'Attribution'],
    findings=[('Some clicks', 'what an AI referral line shows: people who clicked a link inside an AI product'),
              ('No referrer', 'some AI referral visits arrive without one, so a standard analytics setup cannot label them as AI traffic'),
              ('Organic Search', "where Google Analytics puts visits from Google's AI Overviews and AI Mode, according to its help page"),
              ('1 question', 'on your order or enquiry form gives a customer-reported number')],
    faq=[('Does an AI referral line show all traffic from AI assistants?',
          'No. Some AI referral visits arrive with no referrer header, so a standard analytics setup cannot label them as AI traffic. An answer that persuades someone without a click leaves no trace in the line at all.'),
         ('Are visits from AI Overviews in the AI Assistant channel of Google Analytics?',
          "No. Google's help page says the AI Assistant channel excludes AI Overviews and AI Mode, and that the Organic Search channel includes them."),
         ('How should I report AI referrals for the holiday season?',
          'Side by side with your repeated-run results and a short plain note on what is not known: visits without a referrer, influence without a click, and the effect of the season on all sources.')],
    related=[('/bg-070.html', 'BG-070', 'Why GEO Cannot Be Tracked With a Pixel, and What to Show Instead',
              'The argument behind influence without a click.'),
             ('/bg-015.html', 'BG-015', 'Beyond "Are We Mentioned?": The AI Visibility KPIs That Actually Matter',
              'The KPIs to report next to visits.'),
             ('/bg-084.html', 'BG-084', 'A Board-Ready Case for a GEO Budget When There Is No ROI Metric to Show',
              'Putting it in a budget case.')],
    cta_h='Add a check of the answers',
    cta_p="Free check on Gemini: 5 questions about one domain, result in about 60 seconds. No account, no card.",
    og=dict(
        fname="og-bg-145.png",
        kicker="BG-145 · How To",
        lines=[[('Holiday Analytics', 'w')], [('and ', 'w'), ('AI Referrals', 'g')]],
        sub=['What the referral line can support,', 'and what it leaves out.'],
        stats=[('Clicks', 'what a referral line counts', 'BG-145'),
               ('Unseen', 'AI referral visits with no referrer header', 'BG-015'),
               ('Organic', 'where Analytics counts AI Overviews visits', 'Google'),
               ('1', 'form question, asked of customers', 'BG-145')],
        footer='Report It Side by Side',
    ),
    body="""  <p>An AI referral line in your holiday analytics shows that some people clicked a link inside an AI product, and which of your pages they landed on, so report it as a count with the date range next to it. It cannot show who was influenced without clicking or which AI visits arrived with no referrer header, so put it side by side with your repeated-run results and a plain note on what is not known.</p>

  <p>The holiday season is over, and its numbers are now being read for 2027 plans. If you look at traffic sources, you may see visits listed as coming from an AI product. It is tempting to read that as "AI sent us customers" and to put it in the season review. This guide explains what such a line can support, and what it leaves out.</p>

  <div class="callout">
    <div class="callout-label">What this guide rests on, and what it cannot tell you</div>
    <ul>
      <li><a href="/bg-070.html">BrandGEO's article on tracking without a pixel</a> argues that a pixel needs a click to fire, so answers that persuade without a click go unseen. It also notes that when a click does happen, a pixel credits the page the buyer visited last, usually not the one that persuaded them.</li>
      <li><a href="https://support.google.com/analytics/answer/9756891">Google's Analytics help page on default channel groups</a> describes an AI Assistant channel for sources such as ChatGPT and Gemini. It says that channel excludes Google's AI Overviews and AI Mode, which are part of Organic Search.</li>
      <li><a href="https://developers.google.com/search/blog/2026/06/gen-ai-performance-reports">Google announced on June 3, 2026</a> a separate Search Console report for impressions in its generative AI features, and a note on that page says it reached all websites by August 31, 2026. The data stays in the overall performance report.</li>
    </ul>
    <p>It is a planning guide built from public documentation and our earlier articles, with no new data of its own. It promises no position, traffic or revenue. Pages were read on December 28, 2026.</p>
  </div>

  <h2>What a referral line can tell you</h2>

  <p>It tells you that some people clicked a link inside an AI product and arrived at your site. That is real, and it is worth reporting as a count with the date range next to it. It also tells you which of your pages those people landed on, which is useful for a different reason: it shows what the engines are pointing at, and whether that page is ready for a new visitor.</p>

  <h2>What it cannot tell you</h2>

  <ul>
  <li><strong>How many people were influenced without clicking.</strong> Someone can read a shortlist in an assistant, then type your name into a search box or go to your site directly. Nothing in the AI referral line records that the answer played a part.</li>
  <li><strong>Whether the referral came from the page that mattered.</strong> The landing page is where they arrived, not necessarily what convinced them.</li>
  <li><strong>Whether all AI visits are in the line.</strong> Some AI referral visits arrive with no referrer header, so a standard analytics setup cannot label them as AI traffic (<a href="/bg-015.html">BG-015</a>). Check how your analytics tool groups sources before you trust the label, and write down the definition you used.</li>
  <li><strong>Whether Google's AI features sent anyone.</strong> In Google Analytics those visits sit inside Organic Search, so the AI Assistant channel does not count them.</li>
  </ul>

  <h2>Holiday traffic needs its own caution</h2>

  <p>A holiday sale distorts traffic: ads, email, price comparison sites and gift guides can all send visitors at once. A small number of AI referrals inside a very large number of visits is hard to interpret, and December set against January compares two different seasons. Compare like with like, such as the same weeks a year earlier, if you have them and the channel was defined the same way then. Say in the report that the season affects all sources.</p>

  <h2>A reporting layout that holds up</h2>

  <p>Put three things side by side on one slide or page:</p>

  <ol>
  <li><strong>Referral count and landing pages</strong> from AI products, with the date range and the source definition.</li>
  <li><strong>The repeated-run results</strong> for your fixed question list: were you named, was the description accurate, compared with the run before.</li>
  <li><strong>A short note on what is not known</strong>, written plainly: visits without a referrer, influence without a click, season effects.</li>
  </ol>

  <p>This avoids two common mistakes: reporting just the clicks and concluding AI barely matters, or reporting a rise and concluding AI drove the season.</p>

  <h2>One extra question that costs almost nothing</h2>

  <p>If you take orders or enquiries by form or phone, add a single optional question for 2027: how did you hear about us, with "an AI assistant" as one of the options. It will undercount, since people forget or choose the more familiar answer, but it gives you a number that comes from customers rather than from a tracking guess.</p>

  <h2>What to do next</h2>

  <p>Check the pages AI visitors landed on. If they land on the home page, make sure it answers the opening questions a stranger would have. If they land on a holiday offer that has ended, update or retire it. Then run your question list now, and repeat it on a date you set today.</p>

  <p>You can read more in <a href="/blog.html">our research articles</a>, or run the <a href="/#free-audit">free Gemini check</a> to see an answer about your own domain.</p>

  <div class="callout teal">
    <div class="callout-label">The short version</div>
    <p>Report AI referrals as a dated count with landing pages, next to your repeated-run results and a plain note on what the line cannot show. Do not read a change between December and January as proof of anything about AI.</p>
  </div>""",
))

ARTICLES_DAILY.append(dict(
    slug="bg-146", bid="BG-146", date="2027-01-02", date_label="January 2, 2027", read=4,
    tags=['How To', 'Measurement', 'AI Answers'],
    title='A Before-and-After Log of AI Answers for 2027',
    h1='Keeping a Before-and-After Log of <em>AI Answers</em>',
    h1_plain='Keeping a Before-and-After Log of AI Answers',
    seo_title='Keeping a Before-and-After Log of AI Answers',
    subtitle='A good comparison needs notes written on the day. This is a simple log layout for AI answers, with the fields that make a January reading comparable to a later one.',
    meta_desc='A before-and-after comparison of AI answers needs a written before. The fields to log for each answer, the rules that keep it honest, how to read it.',
    og_desc='Nine fields per answer and four rules: a simple log that lets you say what an engine said in January and whether it changed later in 2027.',
    ld_desc='BrandGEO guide to keeping a before-and-after log of AI answers: nine fields per answer, four rules for an honest comparison, and how to read a January 2027 baseline against later runs.',
    keywords='track ai answers over time, ai answers log template, before and after ai visibility, record chatgpt answers, ai visibility baseline spreadsheet, ai visibility baseline 2027',
    about=['AI Visibility', 'Measurement', 'Baseline'],
    findings=[('9', 'fields per answer, from date and model name to the claims made about you'),
              ('4', 'rules that keep the comparison honest'),
              ('1 row', 'per answer, with each run of the same question on its own row'),
              ('0 software', 'needed: a shared spreadsheet is a legitimate method')],
    faq=[('What should I record when I save an AI answer?',
          'The date and time, the engine and model name, the exact question, whether it was a fresh conversation, the full answer as text, whether you were named, each claim about you marked correct or not, the sources shown, and what you changed on your site before the run.'),
         ('Why run the same question more than once?',
          'Answers vary, so two or three runs on the same day are worth more than one. Record each as its own row.'),
         ('Can I quote a rate from a small log?',
          'No. A handful of questions on a handful of engines will not give a rate you can quote. It gives a documented story about specific questions, which is enough to decide what to fix next.')],
    related=[('/bg-015.html', 'BG-015', 'Beyond "Are We Mentioned?": The AI Visibility KPIs That Actually Matter',
              'Consistency over time as a measure.'),
             ('/bg-119.html', 'BG-119', "AI Visibility in Austin: 18 Firms on All Three Engines' Lists, 12 of Them Home Builders",
              'How a published study states its date, engines and models.'),
             ('/bg-103.html', 'BG-103', 'How to Check Whether ChatGPT, Gemini and Claude Describe Your Brand Accurately',
              'Marking each claim right or wrong.')],
    cta_h='Fill in your baseline rows',
    cta_p="Free check on Gemini: 5 questions about one domain, result in about 60 seconds. No account, no card.",
    og=dict(
        fname="og-bg-146.png",
        kicker="BG-146 · How To",
        lines=[[('Before and After', 'w')], [('Keep the ', 'w'), ('Log', 'g')]],
        sub=['The fields to write down for each', 'AI answer, and how to read them later.'],
        stats=[('9', 'fields per answer', 'BG-146'),
               ('4', 'rules for an honest log', 'BG-146'),
               ('1', 'row per answer, per run', 'BG-146'),
               ('0', 'software needed', 'BG-146')],
        footer='Write the Before Down',
    ),
    body="""  <p>To compare AI answers from January with answers later in 2027, keep a log with one row per answer and the same nine fields each time: date and time, engine and model name, the exact question, fresh conversation or not, the full answer as text, named or not, claims about you, sources shown, and notes on what you changed. Keep it honest with four rules: the same questions each time, more than one run per question, a separate change log with dates, and no cleaning up of the past.</p>

  <p>A common reason a before-and-after comparison fails is that the "before" was not written down properly. Someone asked an assistant a few questions during the holidays, remembered the gist, and a few weeks later cannot say whether the answer changed. If you saved answers in December with dates and full text, use them as your earlier reading. If you did not, start the baseline now.</p>

  <div class="callout">
    <div class="callout-label">What this guide rests on, and what it cannot tell you</div>
    <ul>
      <li><a href="/bg-015.html">BrandGEO's KPI article</a> treats consistency across engines and over time as a measurement in its own right. A log supports that when each run is recorded the same way.</li>
      <li><a href="/bg-119.html">BG-119</a> states the date, the engines and the model names used, and says that one day of answers does not rank anyone or explain a choice. This log copies that habit at small scale.</li>
    </ul>
    <p>It is a planning guide built from our earlier articles, with no new data of its own. It promises no position, traffic or revenue. Both articles were read on December 28, 2026.</p>
  </div>

  <h2>The fields</h2>

  <p>One row per answer. Keep these columns:</p>

  <ul>
  <li><strong>Date and time.</strong> Answers change, so the day matters.</li>
  <li><strong>Engine and model name.</strong> If the product shows a model name, copy it. If it does not, write that it did not.</li>
  <li><strong>The exact question.</strong> Paste it. Do not paraphrase, because a reworded question is a different test.</li>
  <li><strong>Fresh conversation or not.</strong> Start a new conversation for each test, so earlier messages are not part of the question, and note it.</li>
  <li><strong>The full answer, as text.</strong> Not a screenshot alone, because you will want to search it later. A screenshot as a backup is fine.</li>
  <li><strong>Named or not.</strong> Yes, no, or mentioned just in passing.</li>
  <li><strong>Claims about you.</strong> Each factual statement on its own line, marked correct, out of date, invented, or cannot tell.</li>
  <li><strong>Sources shown.</strong> If the engine lists links, record which, and whether any are your own pages.</li>
  <li><strong>Notes.</strong> What you changed on your site before this run, and when.</li>
  </ul>

  <h2>Rules that keep the log honest</h2>

  <p><strong>Same questions each time.</strong> Add new questions in a separate section so you do not mix them into the comparison set.</p>

  <p><strong>More than one run per question.</strong> Answers vary, so two or three runs on the same day are worth more than one. Record each as its own row.</p>

  <p><strong>Write the change log separately.</strong> Keep a second sheet listing each site change with its date: page rewritten, policy corrected, listing updated. That sheet is what lets you say "after X, the answer on date Y was Z", which is a claim you can defend, instead of "X worked", which you cannot.</p>

  <p><strong>Do not clean up the past.</strong> If an earlier answer was wrong and you are embarrassed, keep it. The wrong answer is the baseline.</p>

  <h2>How to read it later</h2>

  <p>Pick the date of the next run now. When it arrives, put the two sets of rows for the same question next to each other. Ask three things: did the engine name you, did it say true things, and did it point at your own pages. Where the answer changed and you changed a page, note the sequence. Where the answer changed and you changed nothing, note that too: it is a reminder that the answers move on their own.</p>

  <p>Resist the urge to count. A handful of questions on a handful of engines will not give a rate you can quote. What it gives you is a documented story about specific questions, and that is enough to decide what to fix next.</p>

  <h2>When a log is not enough</h2>

  <p>If your question list grows beyond what you can run by hand, or you need many runs to see a pattern, a tool starts to make sense. Until then, a shared spreadsheet is a legitimate method, and a good one to start from because it forces you to decide what you are measuring.</p>

  <p>For one automated answer to add to your notes, try the <a href="/#free-audit">free Gemini check</a>. It runs once, so log it as a single day. Related reading is in <a href="/blog.html">the BrandGEO research list</a>.</p>

  <div class="callout teal">
    <div class="callout-label">The short version</div>
    <p>One row per answer, the same fields each time, the same questions each time, more than one run per question, a separate sheet of site changes with dates, and no tidying of the past. At the next run, put the rows side by side.</p>
  </div>""",
))
