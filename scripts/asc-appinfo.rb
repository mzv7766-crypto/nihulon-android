# Reads (and with WRITE=yes, sets) the ניהולון App Store age rating and price.
# Never submits anything for review. App Privacy is not in Apple's API, so it isn't touched here.
require 'spaceship'
require 'net/http'
require 'json'

APP_ID = '6849723574'
WRITE = ENV['WRITE'] == 'yes'
TOKEN = Spaceship::ConnectAPI::Token.create(key_id: ENV['ASC_KEY_ID'], issuer_id: ENV['ASC_ISSUER_ID'], key: ENV['ASC_KEY_P8']).text

def api(method, path, body = nil)
  uri = URI("https://api.appstoreconnect.apple.com#{path}")
  req = { get: Net::HTTP::Get, post: Net::HTTP::Post, patch: Net::HTTP::Patch }[method].new(uri)
  req['Authorization'] = "Bearer #{TOKEN}"
  req['Content-Type'] = 'application/json'
  req.body = body.to_json if body
  res = Net::HTTP.start(uri.host, uri.port, use_ssl: true) { |h| h.request(req) }
  data = res.body.to_s.empty? ? {} : JSON.parse(res.body)
  unless res.code.to_i.between?(200, 299)
    puts "HTTP #{res.code} #{method.upcase} #{uri.path}"
    puts JSON.pretty_generate(data['errors'] || data)
    raise "request failed"
  end
  data
end

# ---------- age rating ----------
infos = api(:get, "/v1/apps/#{APP_ID}/appInfos")['data']
infos.each { |i| puts "appInfo #{i['id']} state=#{i['attributes']['appStoreState'] || i['attributes']['state']}" }
info = infos.find { |i| %w[PREPARE_FOR_SUBMISSION DEVELOPER_REJECTED REJECTED].include?(i['attributes']['appStoreState'] || i['attributes']['state']) } || infos.first
decl = api(:get, "/v1/appInfos/#{info['id']}/ageRatingDeclaration")['data']
puts "AGE RATING BEFORE (#{decl['id']}):"
decl['attributes'].each { |k, v| puts "  #{k} = #{v.inspect}" }

LEVELS = %w[NONE INFREQUENT_OR_MILD FREQUENT_OR_INTENSE INFREQUENT FREQUENT]
SKIP = %w[kidsAgeBand ageRatingOverride ageRatingOverrideV2 koreaAgeRatingOverride developerAgeRatingInfoUrl seventeenPlus]
if WRITE
  attrs = {}
  decl['attributes'].each do |k, v|
    next if SKIP.include?(k)
    if v.is_a?(String) && LEVELS.include?(v) then attrs[k] = 'NONE'
    elsif v == true || v == false then attrs[k] = false
    end
  end
  ENV['NIL_BOOL_KEYS'].to_s.split(',').each { |k| attrs[k] = false }
  ENV['NIL_STRING_KEYS'].to_s.split(',').each { |k| attrs[k] = 'NONE' }
  # Honest yes answers: ניהולון shows a worker's location during a shift to their manager.
  ENV['TRUE_KEYS'].to_s.split(',').each { |k| attrs[k] = true }
  puts "SETTING: #{attrs.inspect}"
  api(:patch, "/v1/ageRatingDeclarations/#{decl['id']}", { data: { type: 'ageRatingDeclarations', id: decl['id'], attributes: attrs } })
  after = api(:get, "/v1/appInfos/#{info['id']}/ageRatingDeclaration")['data']
  puts "AGE RATING AFTER:"
  after['attributes'].each { |k, v| puts "  #{k} = #{v.inspect}" }
end

# ---------- price ----------
begin
  sched = api(:get, "/v1/apps/#{APP_ID}/appPriceSchedule?include=baseTerritory,manualPrices")
  puts "PRICE SCHEDULE: #{sched['data'] ? sched['data']['id'] : 'none'}"
  (sched['included'] || []).each { |x| puts "  #{x['type']} #{x['id']} #{x['attributes'].inspect}" }
rescue => e
  puts "PRICE SCHEDULE: none yet (#{e.message})"
end

if WRITE
  points = api(:get, "/v1/apps/#{APP_ID}/appPricePoints?filter[territory]=USA&limit=200")['data']
  free = points.find { |p| p['attributes']['customerPrice'].to_f == 0.0 }
  raise 'no free price point found' unless free
  puts "FREE PRICE POINT: #{free['id']} #{free['attributes'].inspect}"
  body = {
    data: { type: 'appPriceSchedules',
            relationships: {
              app: { data: { type: 'apps', id: APP_ID } },
              baseTerritory: { data: { type: 'territories', id: 'USA' } },
              manualPrices: { data: [{ type: 'appPrices', id: '${price1}' }] } } },
    included: [{ type: 'appPrices', id: '${price1}',
                 attributes: { startDate: nil },
                 relationships: { appPricePoint: { data: { type: 'appPricePoints', id: free['id'] } } } }]
  }
  api(:post, '/v1/appPriceSchedules', body)
  sched = api(:get, "/v1/apps/#{APP_ID}/appPriceSchedule?include=baseTerritory,manualPrices")
  puts "PRICE AFTER:"
  (sched['included'] || []).each { |x| puts "  #{x['type']} #{x['id']} #{x['attributes'].inspect}" }
end

# ---------- availability: every country except mainland China (needs a Chinese ICP number) ----------
if ENV['SET_AVAILABILITY'] == 'yes'
  terr = []
  url = "/v1/territories?limit=200"
  loop do
    page = api(:get, url)
    terr += page['data'].map { |t| t['id'] }
    nxt = page.dig('links', 'next')
    break unless nxt
    url = nxt.sub('https://api.appstoreconnect.apple.com', '')
  end
  puts "TERRITORIES FOUND: #{terr.size}"
  refs = []; inc = []
  terr.each_with_index do |t, i|
    lid = "${t#{i}}"
    refs << { type: 'territoryAvailabilities', id: lid }
    inc << { type: 'territoryAvailabilities', id: lid, attributes: { available: t != 'CHN' },
             relationships: { territory: { data: { type: 'territories', id: t } } } }
  end
  api(:post, '/v2/appAvailabilities', { data: { type: 'appAvailabilities', attributes: { availableInNewTerritories: true },
      relationships: { app: { data: { type: 'apps', id: APP_ID } }, territoryAvailabilities: { data: refs } } }, included: inc })
  puts "AVAILABILITY SET"
end

# ---------- App Review contact (Moshe's own details, given by him on Dec 20 2026) ----------
if ENV['REVIEW_PHONE'].to_s != ''
  v0 = api(:get, "/v1/apps/#{APP_ID}/appStoreVersions?limit=5")['data'].find { |v| (v['attributes']['appStoreState'] || v['attributes']['appVersionState']) == 'PREPARE_FOR_SUBMISSION' }
  rd = api(:get, "/v1/appStoreVersions/#{v0['id']}/appStoreReviewDetail")['data']
  attrs = { contactFirstName: 'Moshe', contactLastName: 'Zaida', contactPhone: ENV['REVIEW_PHONE'], contactEmail: ENV['REVIEW_EMAIL'], demoAccountRequired: false,
            notes: File.read('fastlane/metadata/review_information/notes.txt').strip }
  if rd then api(:patch, "/v1/appStoreReviewDetails/#{rd['id']}", { data: { type: 'appStoreReviewDetails', id: rd['id'], attributes: attrs } })
  else api(:post, '/v1/appStoreReviewDetails', { data: { type: 'appStoreReviewDetails', attributes: attrs, relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: v0['id'] } } } } }) end
  puts "REVIEW CONTACT SET"
  rd2 = api(:get, "/v1/appStoreVersions/#{v0['id']}/appStoreReviewDetail")['data']['attributes']
  puts "NOTES START: #{rd2['notes'].to_s[0, 160].inspect} (#{rd2['notes'].to_s.size} chars)"
end

# ---------- attach the newest valid build and set copyright ----------
if ENV['ATTACH_BUILD'] == 'yes'
  v0 = api(:get, "/v1/apps/#{APP_ID}/appStoreVersions?limit=5")['data'].find { |v| (v['attributes']['appStoreState'] || v['attributes']['appVersionState']) == 'PREPARE_FOR_SUBMISSION' }
  b = api(:get, "/v1/builds?filter[app]=#{APP_ID}&filter[processingState]=VALID&sort=-uploadedDate&limit=1")['data'].first
  api(:patch, "/v1/appStoreVersions/#{v0['id']}/relationships/build", { data: { type: 'builds', id: b['id'] } })
  api(:patch, "/v1/appStoreVersions/#{v0['id']}", { data: { type: 'appStoreVersions', id: v0['id'], attributes: { copyright: '2026 Moshe Zaida' } } })
  chk = api(:get, "/v1/appStoreVersions/#{v0['id']}?include=build")
  puts "VERSION NOW: copyright=#{chk['data']['attributes']['copyright'].inspect} build=#{(chk['included'] || []).map { |x| x['attributes']['version'] }.inspect}"
end

# ---------- release an approved version to the store (only with RELEASE=yes) ----------
if ENV['RELEASE'] == 'yes'
  vr = api(:get, "/v1/apps/#{APP_ID}/appStoreVersions?limit=5")['data'].find { |v| (v['attributes']['appStoreState'] || v['attributes']['appVersionState']) == 'PENDING_DEVELOPER_RELEASE' }
  if vr.nil?
    puts "RELEASE: no version waiting for developer release"
  else
    puts "RELEASE: releasing #{vr['attributes']['versionString']} (#{vr['id']})"
    api(:post, '/v1/appStoreVersionReleaseRequests', { data: { type: 'appStoreVersionReleaseRequests', relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: vr['id'] } } } } })
    puts "RELEASE: request accepted"
  end
end

# ---------- read-only overview ----------
app = api(:get, "/v1/apps/#{APP_ID}")['data']['attributes']
puts "APP: name=#{app['name']} contentRights=#{app['contentRightsDeclaration'].inspect} primaryLocale=#{app['primaryLocale']}"
vers = api(:get, "/v1/apps/#{APP_ID}/appStoreVersions?limit=5")['data']
vers.each { |v| puts "VERSION #{v['attributes']['versionString']} state=#{v['attributes']['appStoreState'] || v['attributes']['appVersionState']}" }
begin
  av = api(:get, "/v2/appAvailabilities/#{APP_ID}")
  puts "AVAILABILITY: #{av['data']['attributes'].inspect}"
  ta = api(:get, "/v2/appAvailabilities/#{av['data']['id']}/territoryAvailabilities?limit=200&include=territory")
  on = ta['data'].count { |t| t['attributes']['available'] }
  puts "TERRITORIES: #{on} available of #{ta['data'].size} (first page)"
rescue => e
  puts "AVAILABILITY: none yet (#{e.message})"
end
begin
  rd = api(:get, "/v1/appStoreVersions/#{vers.first['id']}/appStoreReviewDetail")
  a = rd['data'] ? rd['data']['attributes'] : {}
  puts "REVIEW DETAIL: first=#{a['contactFirstName'].inspect} last=#{a['contactLastName'].inspect} phoneSet=#{!a['contactPhone'].to_s.empty?} email=#{a['contactEmail'].inspect} demoRequired=#{a['demoAccountRequired'].inspect} notesChars=#{a['notes'].to_s.size}"
rescue => e
  puts "REVIEW DETAIL: none yet (#{e.message})"
end
puts "DONE (nothing submitted for review)"
