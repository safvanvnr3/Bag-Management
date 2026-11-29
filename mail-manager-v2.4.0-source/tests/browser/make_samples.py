"""Create two fictional BagReceive workbooks (two MMS, one bag repeated in both)."""
import sys, openpyxl, datetime as dt
out=sys.argv[1]
A=[("KDA1234500001","PL","Kozhikode PH","Malappuram HO","296761001",12.5),
   ("KDA1234500002","PL","Kozhikode PH","Wandoor SO","296761001",8),
   ("EKM2234500003","L","Ernakulam NSH","Nilambur SO","296761002",4.25),
   ("TCR3234500004","PL","Thrissur PH","Kuttayi SO","296761002",6),
   ("TCR3234500005","SPD","Thrissur PH","Tirunavaya SO","296761003",3.1)]
B=[("PKD4234500006","PL","Palakkad PH","Downhill SO","296762001",7),
   ("PKD4234500007","L","Palakkad PH","Edavanna SO","296762001",2),
   ("TCR3234500005","SPD","Thrissur PH","Tirunavaya SO","296761003",3.1),  # repeated from file A
   ("CLT5234500008","PL","Kozhikode PH","Paravanna SO","296762002",9),
   ("CLT5234500009","PL","Kozhikode PH","Irimbiliyam SO","296762002",5)]
def book(name,rows):
    wb=openpyxl.Workbook();ws=wb.active;ws.title="BagReceive"
    ws.append(["Bag Receive Details - Tirur RMS L2U"]);ws.append([])
    ws.append(["Sl No","Bag Number","Bag Type","Closed From Office","Closed To Office","Mail List ID","Weight","Received Date"])
    for i,r in enumerate(rows,1):
        ws.append([i,r[0],r[1],r[2],r[3],int(r[4]),r[5],dt.datetime(2026,11,27,21,10)])
    wb.save(out+"/"+name)
book("BagReceive_Sample_A.xlsx",A);book("BagReceive_Sample_B.xlsx",B)
