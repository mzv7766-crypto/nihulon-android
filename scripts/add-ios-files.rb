# Adds the app's own Swift files to the Xcode "App" target (uses the xcodeproj gem that comes with CocoaPods).
require 'xcodeproj'
proj_path = File.join('ios', 'App', 'App.xcodeproj')
project = Xcodeproj::Project.open(proj_path)
target = project.targets.find { |t| t.name == 'App' } or abort('no App target')
group = project.main_group.find_subpath('App', false) or abort('no App group')
%w[NihulonGooglePlugin.swift NihulonApplePlugin.swift NihulonViewController.swift].each do |name|
  next if group.files.any? { |f| f.path == name }
  ref = group.new_reference(name)
  target.add_file_references([ref])
end
ring = group.files.find { |f| f.path == 'nihulon_short.wav' } || group.new_reference('nihulon_short.wav')
target.add_resources([ring]) unless target.resources_build_phase.files_references.include?(ring)
target.build_configurations.each do |c|
  c.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '15.0'
  c.build_settings['MARKETING_VERSION'] = ENV.fetch('APP_VERSION', '3.2.0')
  c.build_settings['TARGETED_DEVICE_FAMILY'] = '1'
  c.build_settings['CODE_SIGN_ENTITLEMENTS'] = 'App/App.entitlements'
end
project.save
group.new_reference('App.entitlements') unless group.files.any? { |f| f.path == 'App.entitlements' }
project.save
puts '[ios] Swift files added to the App target'
