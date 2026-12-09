/* Shared success feedback for institution workflows. */
(()=>{"use strict";
function ensureDialog(){
 let dialog=document.getElementById("udbhavaActionFeedback");
 if(dialog)return dialog;
 dialog=document.createElement("dialog");dialog.id="udbhavaActionFeedback";dialog.className="udbhava-feedback-dialog";
 const card=document.createElement("div");card.className="udbhava-feedback-card";
 const mark=document.createElement("div");mark.className="udbhava-feedback-mark";mark.setAttribute("aria-hidden","true");mark.textContent="✓";
 const title=document.createElement("h2");title.className="udbhava-feedback-title";title.id="udbhavaFeedbackTitle";
 const message=document.createElement("p");message.className="udbhava-feedback-message";message.id="udbhavaFeedbackMessage";
 const close=document.createElement("button");close.type="button";close.className="btn udbhava-feedback-close";close.textContent="Continue";close.addEventListener("click",()=>dialog.close());
 card.append(mark,title,message,close);dialog.setAttribute("aria-labelledby",title.id);dialog.append(card);document.body.append(dialog);
 dialog.addEventListener("click",event=>{if(event.target===dialog)dialog.close();});
 return dialog;
}
function success(message,title="Update successful"){
 const dialog=ensureDialog();
 dialog.querySelector(".udbhava-feedback-title").textContent=title;
 dialog.querySelector(".udbhava-feedback-message").textContent=message||"Your changes have been saved.";
 if(dialog.open)dialog.close();
 if(typeof dialog.showModal==="function")dialog.showModal();else dialog.setAttribute("open","");
}
window.UdbhavaFeedback={success};
})();