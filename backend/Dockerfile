# Local development image. Production multi-stage image is Phase 6.
FROM mcr.microsoft.com/dotnet/sdk:10.0
RUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY . .
RUN dotnet restore Portfolio.slnx --locked-mode --configfile NuGet.Config && dotnet build Portfolio.slnx --no-restore
RUN dotnet tool restore --configfile NuGet.Config
EXPOSE 8080
CMD ["dotnet", "run", "--project", "src/Portfolio.Api", "--no-build", "--no-launch-profile"]
