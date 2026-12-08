const QUESTIONS = [
  {
    q: "What is the biggest advantage of P2P lending compared with traditional lending?",
    options: [
      "Higher interest rates",
      "Shorter application process",
      "More complicated procedures",
      "Less accessibility"
    ],
    answer: 1,
    explain: "P2P lending loại bỏ các bước xét duyệt rườm rà tại quầy ngân hàng nên quy trình đăng ký nhanh gọn hơn."
  },
  {
    q: "Imagine you are an investor on a P2P lending platform. What should you do before lending money?",
    options: [
      "Invest all your money in one borrower.",
      "Research the borrower and consider the risks.",
      "Ignore the borrower's financial information.",
      "Assume that the platform guarantees your money."
    ],
    answer: 1,
    explain: "Nhà đầu tư cần thẩm định thông tin người vay, điểm tín dụng và phân tán rủi ro thay vì 'tất tay'."
  },
  {
    q: "Do you think P2P lending is suitable for everyone?",
    options: [
      "Yes, because it has no risks.",
      "Yes, because everyone can earn guaranteed profits.",
      "No, because borrowers and investors have different financial needs and risk tolerance.",
      "No, because P2P lending is only for banks."
    ],
    answer: 2,
    explain: "Mỗi người có khẩu vị rủi ro và mục tiêu tài chính khác nhau nên P2P không dành cho tất cả mọi người."
  },
  {
    q: "A borrower finds two loan options: a bank loan with a longer application process and a P2P loan with a lower interest rate but less investor protection. What should the borrower do?",
    options: [
      "Always choose the P2P loan because lower interest rates mean lower overall costs.",
      "Choose the bank loan because traditional lending is always safer.",
      "Compare the total borrowing costs, loan conditions, and potential risks before deciding.",
      "Choose the loan with the fastest approval process."
    ],
    answer: 2,
    explain: "Cần so sánh tổng chi phí vay (gồm cả phí nền tảng), điều khoản và rủi ro trước khi chốt phương án."
  },
  {
    q: "Who bears the risk if a borrower fails to repay a P2P loan?",
    options: [
      "The investor.",
      "The government.",
      "The platform in every case.",
      "Other borrowers."
    ],
    answer: 0,
    explain: "Trong mô hình P2P, nhà đầu tư trực tiếp cho vay nên cũng là người chịu rủi ro mất vốn nếu người vay vỡ nợ."
  },
  {
    q: "What is the biggest challenge for P2P lending platforms?",
    options: [
      "Attracting more borrowers and investors.",
      "Balancing fast lending services with risk management.",
      "Offering lower interest rates than banks.",
      "Making the application process more convenient."
    ],
    answer: 1,
    explain: "Duyệt vay quá nhanh dễ lọt nợ xấu, xét duyệt quá chặt lại mất khách — cân bằng hai yếu tố này là bài toán khó nhất."
  },
  {
    q: "Which of the following is NOT one of the four digital production tools discussed in Unit 4?",
    options: [
      "Crowdfunding",
      "P2P lending",
      "Open-source software",
      "Traditional commercial banking"
    ],
    answer: 3,
    explain: "Ngân hàng thương mại truyền thống (Traditional commercial banking) không thuộc nhóm công cụ sản xuất số trong Unit 4."
  },
  {
    q: "What is the primary role of a P2P lending platform?",
    options: [
      "Lending its own capital like a traditional bank",
      "Providing government deposit insurance for lenders",
      "Matching borrowers and lenders directly online and facilitating transactions",
      "Printing physical loan contracts at bank branches"
    ],
    answer: 2,
    explain: "Sàn P2P đóng vai trò trung gian công nghệ kết nối trực tiếp người cần vay và nhà đầu tư trên môi trường số."
  },
  {
    q: "In a typical P2P lending process, what happens right after a borrower's application is assessed and listed?",
    options: [
      "The government approves the loan",
      "Individual investors choose and fund the loan",
      "The borrower immediately repays the interest",
      "A bank buys the entire loan contract"
    ],
    answer: 1,
    explain: "Sau khi hồ sơ được thẩm định và niêm yết lên sàn, các nhà đầu tư cá nhân sẽ lựa chọn và rót vốn."
  },
  {
    q: "Why can P2P lending often offer lower interest rates than traditional banks?",
    options: [
      "It removes heavy traditional bank branch and intermediary overhead costs",
      "It receives direct subsidies from the central bank",
      "Borrowers never have to pay any service fees",
      "Loans are always backed by real estate collateral"
    ],
    answer: 0,
    explain: "Nhờ cắt giảm chi phí mặt bằng chi nhánh và bộ máy trung gian cồng kềnh nên lãi suất cạnh tranh hơn."
  },
  {
    q: "Why is P2P lending considered riskier than putting money in a traditional bank savings account?",
    options: [
      "P2P platforms never use online technology",
      "P2P loans have fixed 30-year terms only",
      "P2P platforms lack government deposit insurance and strict banking regulation",
      "Borrowers are only allowed to borrow from family members"
    ],
    answer: 2,
    explain: "Khoản đầu tư P2P không có bảo hiểm tiền gửi nhà nước và hành lang giám sát chặt như ngân hàng truyền thống."
  },
  {
    q: "How does P2P lending mainly differ from reward- or donation-based crowdfunding?",
    options: [
      "P2P lending is strictly an offline process",
      "P2P borrowers must repay the principal plus interest to lenders",
      "Crowdfunding requires a bank guarantee for every project",
      "P2P lending is only available to government agencies"
    ],
    answer: 1,
    explain: "P2P lending là quan hệ vay nợ nên người vay phải hoàn trả cả tiền gốc lẫn lãi cho nhà đầu tư."
  }
];
