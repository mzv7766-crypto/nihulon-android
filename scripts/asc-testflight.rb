# TestFlight for ניהולון workers: external group "עובדים" with a public link.
# STEP=prepare: group, public link, build added, Hebrew test info (nothing goes to Apple review).
# STEP=submit: review contact + submit the newest build for TestFlight beta review (only on Moshe's yes).
require 'spaceship'
require 'net/http'
require 'json'
APP_ID = '6849723574'
TOKEN = Spaceship::ConnectAPI::Token.create(key_id: ENV['ASC_KEY_ID'], issuer_id: ENV['ASC_ISSUER_ID'], key: ENV['ASC_KEY_P8']).text
def api(method, path, body = nil)
  uri = URI("https://api.appstoreconnect.apple.com#{path}")
  req = { get: Net::HTTP::Get, post: Net::HTTP::Post, patch: Net::HTTP::Patch }[method].new(uri)
  req['Authorization'] = "Bearer #{TOKEN}"; req['Content-Type'] = 'application/json'
  req.body = body.to_json if body
  res = Net::HTTP.start(uri.host, uri.port, use_ssl: true) { |h| h.request(req) }
  data = res.body.to_s.empty? ? {} : JSON.parse(res.body)
  unless res.code.to_i.between?(200, 299)
    puts "HTTP #{res.code} #{method.upcase} #{uri.path}"; puts JSON.pretty_generate(data['errors'] || data); raise 'request failed'
  end
  data
end

groups = api(:get, "/v1/apps/#{APP_ID}/betaGroups?limit=50")['data']
groups.each { |g| a = g['attributes']; puts "GROUP #{a['name']} internal=#{a['isInternalGroup']} publicLinkEnabled=#{a['publicLinkEnabled']} link=#{a['publicLink'].inspect}" }
builds = api(:get, "/v1/builds?filter[app]=#{APP_ID}&sort=-uploadedDate&limit=5")['data']
builds.each { |b| a = b['attributes']; puts "BUILD #{a['version']} state=#{a['processingState']} expired=#{a['expired']} uploaded=#{a['uploadedDate']}" }
build = builds.find { |b| b['attributes']['processingState'] == 'VALID' && !b['attributes']['expired'] }
raise 'no valid build' unless build

if ENV['STEP'] == 'prepare'
  g = groups.find { |x| x['attributes']['name'] == 'עובדים' }
  unless g
    g = api(:post, '/v1/betaGroups', { data: { type: 'betaGroups',
      attributes: { name: 'עובדים', publicLinkEnabled: true, publicLinkLimitEnabled: false, feedbackEnabled: true },
      relationships: { app: { data: { type: 'apps', id: APP_ID } } } } })['data']
    puts "CREATED GROUP #{g['id']}"
  end
  unless g['attributes']['publicLinkEnabled']
    g = api(:patch, "/v1/betaGroups/#{g['id']}", { data: { type: 'betaGroups', id: g['id'], attributes: { publicLinkEnabled: true, publicLinkLimitEnabled: false } } })['data']
  end
  api(:post, "/v1/betaGroups/#{g['id']}/relationships/builds", { data: [{ type: 'builds', id: build['id'] }] })
  puts "BUILD #{build['attributes']['version']} ADDED TO GROUP"
  # Hebrew test information
  locs = api(:get, "/v1/apps/#{APP_ID}/betaAppLocalizations")['data']
  he = locs.find { |l| l['attributes']['locale'].to_s.start_with?('he') }
  attrs = { description: 'ניהולון: כניסה ויציאה ממשמרת, מעקב מיקום בזמן משמרת בלבד, ודוחות נוכחות לארגון.',
            feedbackEmail: 'mmmrkwt@gmail.com',
            privacyPolicyUrl: 'https://nihulon.m-zaida.com/privacy.html',
            marketingUrl: 'https://nihulon.m-zaida.com/support.html' }
  if he then api(:patch, "/v1/betaAppLocalizations/#{he['id']}", { data: { type: 'betaAppLocalizations', id: he['id'], attributes: attrs } })
  else api(:post, '/v1/betaAppLocalizations', { data: { type: 'betaAppLocalizations', attributes: attrs.merge(locale: 'he'), relationships: { app: { data: { type: 'apps', id: APP_ID } } } } }) end
  bl = api(:get, "/v1/builds/#{build['id']}/betaBuildLocalizations")['data']
  what = 'בדקו כניסה למשמרת, יציאה ממשמרת, ושהמיקום ממשיך להתעדכן גם כשהמסך כבוי.'
  heb = bl.find { |l| l['attributes']['locale'].to_s.start_with?('he') }
  if heb then api(:patch, "/v1/betaBuildLocalizations/#{heb['id']}", { data: { type: 'betaBuildLocalizations', id: heb['id'], attributes: { whatsNew: what } } })
  else api(:post, '/v1/betaBuildLocalizations', { data: { type: 'betaBuildLocalizations', attributes: { locale: 'he', whatsNew: what }, relationships: { build: { data: { type: 'builds', id: build['id'] } } } } }) end
  g = api(:get, "/v1/betaGroups/#{g['id']}")['data']
  puts "PUBLIC LINK: #{g['attributes']['publicLink']}"
end

if ENV['STEP'] == 'submit'
  raise 'REVIEW_PHONE missing' if ENV['REVIEW_PHONE'].to_s.empty?
  rd = api(:get, "/v1/apps/#{APP_ID}/betaAppReviewDetail")['data']
  api(:patch, "/v1/betaAppReviewDetails/#{rd['id']}", { data: { type: 'betaAppReviewDetails', id: rd['id'], attributes: {
    contactFirstName: 'Moshe', contactLastName: 'Zaida', contactPhone: ENV['REVIEW_PHONE'], contactEmail: 'mmmrkwt@gmail.com',
    demoAccountRequired: false,
    notes: 'The app has a no-account demo: on the welcome screen tap "כניסה להדגמה (בלי חשבון)". It shows sample data only. Location is used only while a worker is clocked in to a shift.' } } })
  sub = api(:post, '/v1/betaAppReviewSubmissions', { data: { type: 'betaAppReviewSubmissions', relationships: { build: { data: { type: 'builds', id: build['id'] } } } } })
  puts "SUBMITTED FOR TESTFLIGHT BETA REVIEW: #{sub['data']['attributes'].inspect}"
end

rs = api(:get, "/v1/betaAppReviewSubmissions?filter[build]=#{build['id']}")['data'] rescue []
rs.each { |s| puts "BETA REVIEW STATE: #{s['attributes']['betaReviewState']}" }
puts 'DONE'
