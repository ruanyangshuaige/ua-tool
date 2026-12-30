import {useId} from 'react'

const guides: Record<string, [string, string][]> = {
  "liveads": [
    [
      "Google Ads connection",
      "Kết nối hoặc cấp lại quyền cho tài khoản Google bạn dùng để chạy ads. Nếu đổi tài khoản Google, đồng bộ lại danh sách trước khi thao tác."
    ],
    [
      "My Google Ads accounts",
      "Tìm theo tên hoặc Customer ID. Chọn tài khoản quảng cáo cần làm việc. Tài khoản quản lý (MCC) dùng để mở các tài khoản con được cấp quyền."
    ],
    [
      "Conversion actions",
      "Chọn tài khoản rồi lọc theo App ID hoặc tìm tên event. Kiểm tra đúng package, nguồn và trạng thái trước khi dùng conversion để tối ưu."
    ]
  ],
  "builder": [
    [
      "Setup",
      "Chọn Google Ads account và Application. Kiểm tra mã app, chiến lược CPI/ROAS và conversion. Quick campaign tạo nhanh một bản nháp. Standard sửa từng campaign và Bulk tạo theo tổ hợp thị trường × mức giá thầu."
    ],
    [
      "Campaigns",
      "Điền thị trường, ngôn ngữ, ngân sách và giá thầu cho từng dòng. Sửa trực tiếp Campaign name hoặc chọn Use auto name. Khi kiểm tra với Google Ads, tên trùng sẽ được thêm hậu tố (2), (3)…"
    ],
    [
      "Ad groups",
      "Gán Creative set cho từng nhóm hoặc chọn phạm vi Apply to để gán hàng loạt. Kiểm tra headline, mô tả, hình ảnh và video đúng app và thị trường."
    ],
    [
      "Review & create",
      "Xem tên cuối, tài khoản, ngân sách và số ad group. Chạy Validate để Google kiểm tra. Chỉ khi xác nhận Create Paused, UA Auto mới gửi lệnh tạo thật dưới trạng thái tạm dừng."
    ],
    [
      "Clear draft / Save template",
      "Clear draft xóa bản nháp đang truy cập được. Save template lưu cấu trúc để tái sử dụng trong lần tạo sau."
    ]
  ],
  "campaigns": [
    [
      "Chọn tài khoản và kỳ báo cáo",
      "Chọn Account và Date range, hoặc nhập From/To cho khoảng tuỳ chỉnh. Cost là chi phí, Installs là lượt cài được ghi nhận, Conversion value là giá trị Google Ads quy thuộc, CPI = Cost / Installs và ROAS = Conversion value / Cost."
    ],
    [
      "Tìm, lọc và sắp xếp",
      "Tìm theo tên hoặc ID. Dùng bộ lọc app, GEO, trạng thái và chiến lược để thu hẹp danh sách. Chọn cột hoặc chế độ sắp xếp để rà số liệu."
    ],
    [
      "Sửa và kiểm tra lại",
      "Chọn campaign rồi nhập ngân sách, target hoặc trạng thái cần đổi. Đọc bản so sánh trước/sau, chạy Validate, sau đó xác nhận áp dụng. Mở lịch sử sửa để xem kết quả."
    ],
    [
      "Duplicate to draft / Ad groups",
      "Duplicate to draft sao chép cấu hình thành bản nháp để chỉnh tiếp. Mở dòng campaign để xem nhóm quảng cáo hoặc thêm nhóm mới. Các mục Simulation phía dưới dùng dữ liệu mô phỏng."
    ]
  ],
  "adgroups": [
    [
      "Chọn campaign",
      "Chọn campaign Android đã có trên Google Ads, sau đó chọn bộ creative tương thích với package của app đó."
    ],
    [
      "Thêm nhóm",
      "Nhập tên hoặc tiền tố và số nhóm cần thêm. Kiểm tra bản xem trước rồi xác nhận tạo nhóm ở trạng thái Paused. Nhóm mới dùng ngân sách của campaign hiện có."
    ]
  ],
  "alerts": [
    [
      "Bốn quy tắc cảnh báo",
      "Bật các quy tắc theo dõi vượt ngân sách CPI, vượt ngân sách kèm ROAS dưới target, đã chi X nhưng chưa có install và ROAS từ 120% để cân nhắc tăng ngân sách gấp đôi."
    ],
    [
      "Phạm vi và lịch",
      "Chọn Tất cả app hoặc chỉ định một hay nhiều app theo package. Bốn quy tắc dùng chung cho phạm vi bạn chọn. Hệ thống kiểm tra số liệu hôm nay mỗi 15 phút theo lịch dự kiến. Mỗi quy tắc gửi tối đa một cảnh báo mỗi ngày cho cùng campaign."
    ],
    [
      "Preview, Telegram và lịch sử",
      "Chọn Preview now để kiểm tra rule trên số liệu thật. Khi kết quả hợp lý, bật Enable monitoring, xác nhận quyền xem dữ liệu của nhóm Telegram rồi Save settings. Alert history ghi các lần gửi."
    ]
  ],
  "jobs": [
    [
      "Real Google Ads jobs",
      "Mở từng tác vụ để xem trạng thái, tên đã xác nhận và kết quả Google Ads trả về. Khi kết quả chưa rõ, đối chiếu tài khoản và lịch sử trước khi gửi lại."
    ],
    [
      "Simulation jobs",
      "Xem các lần tạo mô phỏng. Duplicate to draft dùng lại cấu hình để tạo bản nháp mới."
    ]
  ],
  "spy": [
    [
      "Explorer / Library",
      "Lọc mẫu theo nền tảng, GEO hoặc từ khóa. Mở Nguồn để đối chiếu quảng cáo gốc và gán mã app để lưu vào Library."
    ],
    [
      "Tracking / Activity",
      "Theo dõi advertiser để nhận cảnh báo khi khớp. Admin có thể cấu hình nguồn dữ liệu, chạy thử trước khi bật lịch và kiểm tra Activity. Mỗi nguồn có phạm vi riêng."
    ]
  ],
  "conversions": [
    [
      "Tạo conversion mẫu",
      "Khai báo Account, App, Source và Event để thử cấu hình. Chọn tối ưu Primary/Secondary và giá trị phù hợp với mục đích mô phỏng."
    ],
    [
      "Đối chiếu với dữ liệu thật",
      "Khi chạy live, xem conversion đã đồng bộ trong Accounts & conversions và chọn đúng event Google Ads trong Create campaigns."
    ]
  ],
  "creative": [
    [
      "Tạo Creative set",
      "Đặt tên dễ tìm, gán app nếu bộ asset chỉ dành cho một package. Nhập mỗi headline, mô tả và URL YouTube trên một dòng."
    ],
    [
      "Ảnh và kiểm tra asset",
      "Tải ảnh gốc, kiểm tra lỗi kích thước và nội dung theo màn hình. Sửa hoặc xóa asset trong bộ trước khi chọn bộ này cho ad group."
    ]
  ],
  "apps": [
    [
      "App code / Short app name",
      "Dùng mã nội bộ và tên ngắn nhất quán để đặt tên campaign. Ví dụ mã APP76 và tên IPTV."
    ],
    [
      "Package / Application",
      "Đối chiếu Android package với Google Play. Ở chế độ live, đồng bộ từ tài khoản hợp lệ rồi lưu thông tin đặt tên cho app."
    ]
  ],
  "templates": [
    [
      "Lưu và dùng template",
      "Lưu cấu trúc từ Create campaigns. Khi dùng lại, chọn template và kiểm tra tài khoản, app, giá thầu, conversion và creative trước khi áp vào bản nháp."
    ],
    [
      "Quản lý template",
      "Đặt tên theo mục đích như CPI test hoặc ROAS scale để team dễ tìm. Rà lại cấu hình sau khi áp dụng."
    ]
  ],
  "markets": [
    [
      "Danh sách GEO",
      "Đặt tên nhóm thị trường và thêm quốc gia bằng mã hoặc ô tìm kiếm. Thêm riêng các nước cần loại trừ."
    ],
    [
      "Worldwide / sử dụng preset",
      "Bật Worldwide khi cần nhắm rộng. Rà danh sách loại trừ và tuỳ chọn hiện diện trước khi chọn preset cho campaign."
    ]
  ],
  "languages": [
    [
      "Tạo hoặc xoá preset",
      "Nhập tên ngôn ngữ để thêm vào lựa chọn khi lập campaign. Với campaign live, chọn ngôn ngữ Google Ads hỗ trợ và kiểm tra creative đã bản địa hoá."
    ]
  ],
  "myaccounts": [
    [
      "Tài khoản được chia sẻ",
      "Xem các tài khoản demo gắn với email đang đăng nhập. Chọn đúng tài khoản khi lập bản nháp mô phỏng."
    ]
  ],
  "accounts": [
    [
      "Danh mục tài khoản demo",
      "Tạo hoặc sửa tên, Customer ID, tiền tệ, múi giờ và email được chia sẻ để team thử quy trình lập campaign. Quyền live xem ở Accounts & conversions."
    ]
  ],
  "users": [
    [
      "Thêm và cấp quyền",
      "Nhập email đăng nhập chính xác. Admin quản lý người dùng; UA làm việc theo quyền workspace và Google Ads của email đó. Dùng Active để bật hoặc tắt quyền vào công cụ."
    ],
    [
      "Sync / Refresh",
      "Tải lại sau khi cấp quyền. Người được thêm dùng đúng email đã duyệt để đăng nhập Google."
    ]
  ],
  "audit": [
    [
      "Đọc lịch sử thay đổi",
      "Xem thời gian, người thao tác, hành động và đối tượng. Mở chi tiết để so sánh Before và After. Export CSV phục vụ đối chiếu nội bộ."
    ]
  ],
  "settings": [
    [
      "Appearance",
      "Chọn Light, Dark hoặc System để theo giao diện thiết bị."
    ],
    [
      "Data mode",
      "Kiểm tra đang ở chế độ live hay demo trước khi thao tác. Chọn chế độ phù hợp để làm việc hoặc tập thử."
    ],
    [
      "Demo backup / Reset demo",
      "Xuất bản sao dữ liệu demo trước khi thử nhập lại hoặc reset. Reset demo khôi phục dữ liệu mẫu trong môi trường mô phỏng."
    ]
  ]
}
const fields: Record<string, string> = {
  "Account": "Chọn tài khoản đang thao tác. Đối chiếu Customer ID trước khi lưu hoặc chạy thật.",
  "Google Ads account": "Kiểm tra đúng tên và Customer ID, nhất là khi có nhiều tài khoản cùng tên.",
  "Application": "Chọn đúng app Android theo package Google Play.",
  "App": "Chọn app tương ứng với campaign hoặc tài nguyên này.",
  "App code": "Nhập mã nội bộ dùng trong tên campaign, ví dụ APP76.",
  "Short app name": "Nhập tên app ngắn, ví dụ IPTV, để dễ đọc tên campaign.",
  "Package name": "Nhập Android package chính xác như trên Google Play.",
  "Account name": "Đặt tên dễ phân biệt và đối chiếu với Customer ID.",
  "Campaign name": "Nhập trực tiếp tên cần dùng, hoặc xoá nội dung để công cụ tự đặt tên.",
  "Market": "Chọn preset GEO và kiểm tra quốc gia nhắm mục tiêu, quốc gia loại trừ.",
  "Markets": "Chọn các preset GEO sẽ tham gia vào ma trận tạo campaign.",
  "Strategy": "CPI tối ưu lượt cài, ROAS tối ưu giá trị chuyển đổi so với chi phí.",
  "Daily budget": "Nhập ngân sách trung bình mỗi ngày bằng tiền tệ của tài khoản.",
  "Target CPI": "Nhập chi phí mục tiêu trên mỗi lượt cài theo tiền tệ tài khoản.",
  "Target ROAS": "Nhập tỷ lệ phần trăm. Ví dụ 70 nghĩa là mục tiêu ROAS 70%.",
  "ROAS targets": "Nhập các mức ROAS theo %, phân tách bằng dấu phẩy để tạo ma trận.",
  "CPI bids": "Nhập từng mức CPI theo tiền tệ tài khoản, ngăn cách bằng dấu phẩy.",
  "Language": "Chọn ngôn ngữ campaign phù hợp với thị trường và nội dung quảng cáo.",
  "Language / preset name": "Nhập ngôn ngữ để dùng lại khi cấu hình campaign.",
  "Location option": "Presence tập trung người đang ở hoặc thường ở GEO. Presence or interest có thể gồm cả người quan tâm đến GEO đó.",
  "Location option (demo)": "Chọn nhắm người ở GEO hoặc cả người quan tâm đến GEO trong dữ liệu mô phỏng.",
  "Install conversion (Google Play)": "Chọn hành động cài đặt Google Play gắn với đúng app.",
  "In-app conversions": "Chọn event trong app tương ứng với chiến lược tối ưu, ví dụ impression revenue cho IAA ROAS.",
  "Naming date": "Ngày dùng trong tên tự động của campaign.",
  "Start date": "Ngày bắt đầu theo múi giờ của tài khoản Google Ads.",
  "End date (optional)": "Để trống nếu chưa định ngày kết thúc.",
  "Campaign status": "Chọn trạng thái cho dữ liệu mô phỏng.",
  "Simulation status (real creation always Paused)": "Trạng thái dùng khi mô phỏng. Tạo thật luôn bắt đầu ở Paused.",
  "Status": "Chọn trạng thái phù hợp. Paused tạm dừng, Enabled cho phép phân phối khi đủ điều kiện.",
  "Ad groups": "Kiểm tra số nhóm và nội dung quảng cáo được gán trong mỗi campaign.",
  "Ad groups per campaign": "Nhập số nhóm quảng cáo cần tạo cho mỗi campaign.",
  "Groups per campaign": "Nhập số nhóm cần tạo trên mỗi tổ hợp ma trận.",
  "New ad groups / campaign": "Nhập số nhóm mới thêm vào mỗi campaign đã chọn.",
  "Number of new ad groups (1–100)": "Nhập số nhóm mới từ 1 đến 100.",
  "Name prefix": "Nhập tiền tố để dễ nhận ra nhóm được tạo theo lô.",
  "Name": "Nhập tên dễ tìm khi chọn lại mục này.",
  "Creative set": "Chọn bộ nội dung chứa text, ảnh và video phù hợp với app.",
  "Creative set name": "Đặt tên theo app, chủ đề, ngôn ngữ hoặc phiên bản.",
  "Headlines": "Mỗi tiêu đề trên một dòng. Dùng bộ đếm để soát độ dài.",
  "Descriptions": "Mỗi mô tả trên một dòng. Kiểm tra độ dài và ngôn ngữ.",
  "YouTube URLs": "Dán một URL video YouTube trên mỗi dòng và kiểm tra đã đúng video.",
  "Apply to": "Chọn phạm vi nhận thay đổi trước khi áp dụng hàng loạt.",
  "Template name": "Đặt tên theo chiến lược hoặc luồng chạy để dễ chọn lại.",
  "Template": "Chọn cấu hình đã lưu rồi kiểm tra lại các trường trên bản nháp.",
  "Use shared template structure": "Áp cấu trúc dùng chung, sau đó kiểm tra các tham số cho app và tài khoản hiện tại.",
  "Target countries (codes or English country names)": "Chọn hoặc nhập quốc gia mục tiêu bằng mã hoặc tên tiếng Anh.",
  "Search / add country": "Tìm theo tên hoặc mã nước rồi chọn để thêm vào danh sách.",
  "Exclude countries": "Thêm các nước cần loại khỏi vùng nhắm mục tiêu.",
  "Shared emails": "Nhập email tài khoản được chia sẻ quyền trong dữ liệu demo.",
  "Work email": "Dùng đúng email được duyệt vào workspace.",
  "Event": "Nhập tên event theo quy ước đo lường của app.",
  "Source": "Chọn nguồn ghi nhận event, ví dụ Google Play hoặc nguồn đo lường trong app.",
  "Budget (optional)": "Nhập ngân sách mới cho các dòng đã chọn hoặc để trống để giữ giá trị cũ.",
  "Bid (optional, same strategy only)": "Nhập target mới khi các campaign đã chọn cùng chiến lược. Để trống để giữ giá trị cũ.",
  "Currency": "Dùng mã tiền tệ theo tài khoản, ví dụ USD hoặc VND.",
  "Timezone": "Dùng múi giờ của tài khoản, ví dụ Asia/Ho_Chi_Minh.",
  "Customer ID": "Nhập mã tài khoản hiển thị trong Google Ads.",
  "Role": "Chọn Admin để quản trị workspace hoặc UA để thao tác theo quyền được cấp.",
  "Display name": "Nhập tên người dùng để team dễ nhận biết.",
  "Conversion value": "Giá trị ghi nhận trên conversion. Kiểm tra nguồn giá trị trước khi dùng với ROAS.",
  "Optimization": "Chọn cách event được dùng trong tối ưu. Primary thường dùng cho đặt giá thầu.",
  "Count": "Chọn cách đếm conversion phù hợp với event.",
  "Android package name": "Nhập Android package đúng trên Google Play, ví dụ com.example.app.",
  "Default / fixed value": "Nhập giá trị cố định hoặc giá trị dự phòng khi sự kiện không gửi giá trị động.",
  "Click-through window (days)": "Số ngày sau lượt nhấp mà một chuyển đổi còn đủ điều kiện được ghi nhận.",
  "Account timezone": "Dùng múi giờ IANA như Asia/Ho_Chi_Minh để xác định ngày báo cáo.",
  "Customer ID (mock)": "Nhập mã tài khoản dùng trong dữ liệu demo.",
  "Email": "Nhập đúng email Google mà người dùng sẽ dùng để đăng nhập.",
  "Conversion window": "Chọn thời gian sau tương tác mà conversion còn được ghi nhận."
}

export function getFieldHelp(label: string) {
 const name = label.replace(/^Default target /, 'Target ')
 if (name.startsWith('Target ROAS')) return fields['Target ROAS']
 if (name.startsWith('Target CPI')) return fields['Target CPI']
 if (name.startsWith('Daily budget')) return fields['Daily budget']
 if (name.startsWith('YouTube URLs')) return fields['YouTube URLs']
 if (name.startsWith('In-app') && name.includes('conversion')) return fields['In-app conversions']
 return Object.hasOwn(fields, label) ? fields[label] : undefined
}

export function PageGuide({page}: {page: string}) {
 const topics = guides[page]
 const id = useId()
 if (!topics) return null
 return <details className="ua-page-guide" lang="vi">
  <summary aria-controls={id}>Hướng dẫn sử dụng</summary>
  <dl id={id}>{topics.map(([label, instructions])=><div key={label}><dt>{label}</dt><dd>{instructions}</dd></div>)}</dl>
 </details>
}

export function HelpText({children}: {children?: string}) {
 return children ? <small lang="vi" className="ua-field-help">{children}</small> : null
}
