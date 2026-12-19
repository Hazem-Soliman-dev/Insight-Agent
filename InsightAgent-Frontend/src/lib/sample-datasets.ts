const SAMPLE_CUSTOMERS_CSV = `id,name,email,segment,country,signup_date
1,Amira Hassan,amira.hassan@example.com,Enterprise,Egypt,2026-01-10
2,Omar Khalid,omar.khalid@example.com,SMB,UAE,2026-01-18
3,Lina Mansour,lina.mansour@example.com,Enterprise,Saudi Arabia,2026-01-25
4,Youssef Nabil,youssef.nabil@example.com,Startup,Egypt,2026-02-02
5,Sara Al-Farsi,sara.alfarsi@example.com,Enterprise,UAE,2026-02-11
6,Karim Adel,karim.adel@example.com,SMB,Egypt,2026-02-19
7,Nadia Farouk,nadia.farouk@example.com,Enterprise,Jordan,2026-02-27
8,Tarek Mostafa,tarek.mostafa@example.com,Startup,Egypt,2026-03-04
9,Maya Haddad,maya.haddad@example.com,SMB,Lebanon,2026-03-12
10,Daniel Brooks,daniel.brooks@example.com,Enterprise,UK,2026-03-19
11,Emma Carter,emma.carter@example.com,SMB,US,2026-03-25
12,Noah Bennett,noah.bennett@example.com,Enterprise,US,2026-04-02
13,Sofia Rossi,sofia.rossi@example.com,Startup,Italy,2026-04-09
14,Liam Weber,liam.weber@example.com,Enterprise,Germany,2026-04-16
15,Hana Salem,hana.salem@example.com,SMB,Saudi Arabia,2026-04-22
16,Rami Ziad,rami.ziad@example.com,Startup,Jordan,2026-04-29
17,Chloe Martin,chloe.martin@example.com,Enterprise,France,2026-05-05
18,Ziad Sherif,ziad.sherif@example.com,SMB,Egypt,2026-05-12
19,Priya Nair,priya.nair@example.com,Enterprise,India,2026-05-19
20,Adam Grant,adam.grant@example.com,Startup,UK,2026-05-24
`;

const SAMPLE_ORDERS_CSV = `id,customer_id,product_category,amount,status,order_date
101,1,Enterprise Software,1450.00,completed,2026-01-15
102,1,Consulting,820.00,completed,2026-02-12
103,1,Cloud Analytics,640.00,completed,2026-03-18
104,2,Retail SaaS,290.00,completed,2026-01-22
105,2,Retail SaaS,310.00,completed,2026-03-01
106,3,Enterprise Software,1980.00,completed,2026-01-29
107,3,Cloud Analytics,760.00,completed,2026-02-24
108,3,Consulting,540.00,completed,2026-04-03
109,4,Retail SaaS,180.00,completed,2026-02-07
110,4,Training,120.00,refunded,2026-02-28
111,5,Enterprise Software,2200.00,completed,2026-02-15
112,5,Cloud Analytics,950.00,completed,2026-03-22
113,6,Retail SaaS,420.00,completed,2026-02-25
114,6,Training,250.00,completed,2026-04-10
115,7,Enterprise Software,1320.00,completed,2026-03-02
116,7,Consulting,610.00,completed,2026-04-14
117,8,Retail SaaS,195.00,completed,2026-03-08
118,8,Retail SaaS,210.00,pending,2026-05-01
119,9,Cloud Analytics,480.00,completed,2026-03-17
120,9,Training,190.00,completed,2026-04-19
121,10,Enterprise Software,1780.00,completed,2026-03-24
122,10,Consulting,890.00,completed,2026-04-28
123,11,Retail SaaS,340.00,completed,2026-03-30
124,11,Cloud Analytics,520.00,completed,2026-05-04
125,12,Enterprise Software,2450.00,completed,2026-04-05
126,12,Cloud Analytics,1100.00,completed,2026-05-09
127,13,Retail SaaS,230.00,completed,2026-04-13
128,13,Training,140.00,completed,2026-05-11
129,14,Enterprise Software,1640.00,completed,2026-04-20
130,14,Consulting,720.00,completed,2026-05-15
131,15,Retail SaaS,360.00,completed,2026-04-26
132,15,Cloud Analytics,490.00,completed,2026-05-18
133,16,Retail SaaS,175.00,refunded,2026-05-02
134,16,Training,160.00,completed,2026-05-20
135,17,Enterprise Software,1890.00,completed,2026-05-08
136,17,Consulting,680.00,completed,2026-05-22
137,18,Retail SaaS,390.00,completed,2026-05-14
138,18,Cloud Analytics,530.00,pending,2026-05-26
139,19,Enterprise Software,2120.00,completed,2026-05-21
140,20,Retail SaaS,260.00,completed,2026-05-27
`;

export function createSampleDatasetFiles(): File[] {
  return [
    new File([SAMPLE_CUSTOMERS_CSV], 'customers.csv', { type: 'text/csv' }),
    new File([SAMPLE_ORDERS_CSV], 'orders.csv', { type: 'text/csv' }),
  ];
}
