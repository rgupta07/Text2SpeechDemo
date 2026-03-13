using SpeechToTextApi.Hubs;
using SpeechToTextApi.Services;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddSignalR();
builder.Services.AddSingleton<TranscriptionService>();

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAngularDev", policy =>
    {
        policy.WithOrigins("http://localhost:4200", "https://lively-sea-0ceb61410.2.azurestaticapps.net")
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials();
    });
});

var app = builder.Build();

app.UseCors("AllowAngularDev");

app.MapHub<TranscriptionHub>("/transcriptionHub")
   .RequireCors("AllowAngularDev");

app.Run();
